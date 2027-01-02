import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
import { prisma } from "../../../../lib/db.server";
import { applyMidtransRefundNotification } from "../../services/payment-refund-webhook.server";

const PROVIDER = "midtrans";

type MidtransConfig = {
  serverKey: string;
  signatureSecretKey: string;
  previousSignatureSecretKey?: string;
  environment: "sandbox" | "production";
  merchantId?: string;
};

function getConfig(): MidtransConfig {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  const signatureSecretKey = process.env.MIDTRANS_SIGNATURE_SECRET_KEY;
  if (!serverKey) throw new Error("MIDTRANS_SERVER_KEY belum dikonfigurasi.");
  if (!signatureSecretKey) throw new Error("MIDTRANS_SIGNATURE_SECRET_KEY belum dikonfigurasi.");
  const environment = process.env.MIDTRANS_ENVIRONMENT === "production" ? "production" : "sandbox";
  return {
    serverKey,
    signatureSecretKey,
    previousSignatureSecretKey: process.env.MIDTRANS_PREVIOUS_SIGNATURE_SECRET_KEY,
    environment,
    merchantId: process.env.MIDTRANS_MERCHANT_ID,
  };
}

function snapApiBase(environment: MidtransConfig["environment"]) {
  return environment === "production"
    ? "https://app.midtrans.com"
    : "https://app.sandbox.midtrans.com";
}

function statusApiBase(environment: MidtransConfig["environment"]) {
  return environment === "production"
    ? "https://api.midtrans.com"
    : "https://api.sandbox.midtrans.com";
}

function authorization(serverKey: string) {
  return `Basic ${Buffer.from(`${serverKey}:`, "utf8").toString("base64")}`;
}

function toMinorAmount(value: number | string) {
  const text = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) throw new Error("Nominal transaksi tidak valid.");
  const [whole, fraction = ""] = text.split(".");
  return BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
}

function parseMidtransExpiry(value?: string) {
  if (!value) return undefined;
  const normalized = value.includes("T") || /[+-]\\d{2}:?\\d{2}$/.test(value)
    ? value
    : `${value.replace(" ", "T")}+07:00`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function paymentOrderId() {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `PAY-${date}-${randomUUID().slice(0, 12).toUpperCase()}`;
}

export async function createMidtransSnapPayment(input: {
  invoiceId: string;
  organizationId: string;
  idempotencyKey: string;
  requestedAmount?: number;
}) {
  const config = getConfig();
  const { invoiceId, organizationId, idempotencyKey, requestedAmount } = input;
  if (!idempotencyKey || idempotencyKey.length > 120) {
    throw new Error("Idempotency-Key wajib diisi dan maksimal 120 karakter.");
  }

  const existing = await prisma.payment.findUnique({
    where: { idempotencyKey },
    include: { gatewayTransactions: { where: { provider: PROVIDER }, take: 1 } },
  });
  if (existing) {
    const attempt = existing.gatewayTransactions[0];
    if (!attempt || attempt.invoiceId !== invoiceId) {
      throw new Error("Idempotency-Key sudah digunakan untuk permintaan lain.");
    }
    if (attempt.snapToken && attempt.paymentUrl) {
      return {
        paymentId: existing.id,
        orderId: attempt.externalReference,
        snapToken: attempt.snapToken,
        redirectUrl: attempt.paymentUrl,
        clientKey: process.env.MIDTRANS_CLIENT_KEY ?? null,
        environment: config.environment,
        reused: true,
      };
    }
    throw new Error("Permintaan pembayaran dengan Idempotency-Key ini sedang diproses atau telah gagal. Gunakan key baru untuk percobaan baru.");
  }

  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, rental: { organizationId } },
    include: {
      rental: {
        include: {
          residents: {
            where: { isPrimary: true, status: "active" },
            include: { resident: true },
          },
        },
      },
    },
  });
  if (!invoice) throw new Error("Invoice tidak ditemukan pada organisasi aktif.");
  if (["draft", "cancelled"].includes(invoice.status)) throw new Error("Invoice belum dapat dibayar.");
  if (invoice.status === "paid") throw new Error("Invoice sudah lunas.");

  const outstanding = Math.max(0, Number(invoice.totalAmount.toString()) - Number(invoice.paidAmount.toString()));
  const amount = requestedAmount ?? outstanding;
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > outstanding) {
    throw new Error("Nominal pembayaran harus berupa rupiah bulat dan tidak melebihi saldo invoice.");
  }
  const resident = invoice.rental.residents[0]?.resident;
  if (!resident) throw new Error("Penghuni utama belum terhubung ke kontrak sewa.");

  const orderId = paymentOrderId();
  let payment: Awaited<ReturnType<typeof prisma.payment.create>>;
  let gatewayTransaction: Awaited<ReturnType<typeof prisma.paymentGatewayTransaction.create>>;
  try {
    ({ payment, gatewayTransaction } = await prisma.$transaction(async (tx) => {
      const createdPayment = await tx.payment.create({
        data: {
          organizationId: invoice.rental.organizationId,
          residentId: resident.id,
          paymentNumber: orderId,
          idempotencyKey,
          amount,
          method: "midtrans",
          status: "pending",
          notes: `Pembayaran online untuk ${invoice.invoiceNumber}`,
        },
      });
      const createdGateway = await tx.paymentGatewayTransaction.create({
        data: {
          paymentId: createdPayment.id,
          invoiceId: invoice.id,
          provider: PROVIDER,
          externalReference: orderId,
          grossAmount: amount,
          status: "creating",
        },
      });
      return { payment: createdPayment, gatewayTransaction: createdGateway };
    }));
  } catch (error) {
    if ((error as { code?: string })?.code === "P2002") {
      const raced = await prisma.payment.findUnique({
        where: { idempotencyKey },
        include: { gatewayTransactions: { where: { provider: PROVIDER }, take: 1 } },
      });
      const racedAttempt = raced?.gatewayTransactions[0];
      if (raced && racedAttempt?.invoiceId === invoiceId && racedAttempt.snapToken && racedAttempt.paymentUrl) {
        return {
          paymentId: raced.id,
          orderId: racedAttempt.externalReference,
          snapToken: racedAttempt.snapToken,
          redirectUrl: racedAttempt.paymentUrl,
          clientKey: process.env.MIDTRANS_CLIENT_KEY ?? null,
          environment: config.environment,
          reused: true,
        };
      }
    }
    throw error;
  }

  const payload = {
    transaction_details: { order_id: orderId, gross_amount: amount },
    customer_details: {
      first_name: resident.fullName,
      email: resident.email ?? undefined,
      phone: resident.phone ?? undefined,
    },
    item_details: [{
      id: invoice.invoiceNumber.slice(0, 50),
      price: amount,
      quantity: 1,
      name: `Pembayaran ${invoice.invoiceNumber}`.slice(0, 50),
    }],
    custom_field1: invoice.id,
  };

  let definiteProviderRejection = false;
  try {
    const response = await fetch(`${snapApiBase(config.environment)}/snap/v1/transactions`, {
      method: "POST",
      headers: {
        Authorization: authorization(config.serverKey),
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok && response.status >= 400 && response.status < 500 && response.status !== 429) {
      definiteProviderRejection = true;
    }
    const result = await response.json() as {
      token?: string;
      redirect_url?: string;
      error_messages?: string[];
      [key: string]: unknown;
    };
    if (!response.ok || !result.token || !result.redirect_url) {
      throw new Error(result.error_messages?.join(", ") || `Midtrans Snap gagal (${response.status}).`);
    }
    await prisma.paymentGatewayTransaction.update({
      where: { id: gatewayTransaction.id },
      data: {
        snapToken: result.token,
        paymentUrl: result.redirect_url,
        status: "pending",
        rawResponse: result as object,
      },
    });
    return {
      paymentId: payment.id,
      orderId,
      snapToken: result.token,
      redirectUrl: result.redirect_url,
      clientKey: process.env.MIDTRANS_CLIENT_KEY ?? null,
      environment: config.environment,
      reused: false,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Midtrans request gagal.";
    if (definiteProviderRejection) {
      await prisma.$transaction([
        prisma.paymentGatewayTransaction.update({ where: { id: gatewayTransaction.id }, data: { status: "failed" } }),
        prisma.payment.update({ where: { id: payment.id }, data: { status: "failed", notes: message.slice(0, 500) } }),
      ]);
    } else {
      // Network errors / 5xx can happen after Midtrans has created the order.
      // Keep the payment pending and reconcile by order_id before allowing a new attempt.
      await prisma.paymentGatewayTransaction.update({
        where: { id: gatewayTransaction.id },
        data: { status: "unknown", rawResponse: { uncertainty: message.slice(0, 500) } },
      });
    }
    throw error;
  }
}


export type MidtransCorePaymentMethod = "bca" | "bni" | "bri" | "qris";

type MidtransCoreChargeResponse = {
  status_code?: string;
  status_message?: string;
  transaction_id?: string;
  order_id?: string;
  transaction_status?: string;
  gross_amount?: string;
  expiry_time?: string;
  va_numbers?: Array<{ bank?: string; va_number?: string }>;
  actions?: Array<{ name?: string; url?: string; method?: string }>;
};

function corePaymentDetails(value: unknown): { paymentType: string | null; bank: string | null; vaNumber: string | null; qrCodeUrl: string | null; expiryTime: string | null } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { paymentType: null, bank: null, vaNumber: null, qrCodeUrl: null, expiryTime: null };
  const data = value as Record<string, unknown>;
  return {
    paymentType: typeof data.paymentType === "string" ? data.paymentType : null,
    bank: typeof data.bank === "string" ? data.bank : null,
    vaNumber: typeof data.vaNumber === "string" ? data.vaNumber : null,
    qrCodeUrl: typeof data.qrCodeUrl === "string" ? data.qrCodeUrl : null,
    expiryTime: typeof data.expiryTime === "string" ? data.expiryTime : null,
  };
}

/** Create a resident-facing payment using Midtrans Core API (not Snap). */
export async function createMidtransCorePayment(input: {
  invoiceId: string;
  organizationId: string;
  residentId: string;
  idempotencyKey: string;
  method: MidtransCorePaymentMethod;
  requestedAmount?: number;
}) {
  const config = getConfig();
  if (!input.idempotencyKey || input.idempotencyKey.length > 120) {
    throw new Error("Idempotency-Key wajib diisi dan maksimal 120 karakter.");
  }

  const existing = await prisma.payment.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: { gatewayTransactions: { where: { provider: PROVIDER }, take: 1 } },
  });
  if (existing) {
    const attempt = existing.gatewayTransactions[0];
    if (!attempt || attempt.invoiceId !== input.invoiceId || existing.residentId !== input.residentId ||
        (existing.method !== "qris" && existing.method !== "virtual_account")) {
      throw new Error("Idempotency-Key sudah digunakan untuk permintaan lain.");
    }
    const details = corePaymentDetails(attempt.rawResponse);
    const sameMethod = input.method === "qris"
      ? existing.method === "qris"
      : existing.method === "virtual_account" && details.bank === input.method;
    if (!sameMethod) throw new Error("Idempotency-Key sudah digunakan untuk metode pembayaran lain.");
    if (attempt.status === "pending" && (details.vaNumber || details.qrCodeUrl)) {
      return {
        paymentId: existing.id, orderId: attempt.externalReference,
        method: details.paymentType, bank: details.bank, vaNumber: details.vaNumber,
        qrCodeUrl: details.qrCodeUrl, expiresAt: details.expiryTime, reused: true,
      };
    }
    if (attempt.status === "unknown") {
      return {
        paymentId: existing.id, orderId: attempt.externalReference,
        method: details.paymentType, bank: details.bank, vaNumber: details.vaNumber,
        qrCodeUrl: details.qrCodeUrl, expiresAt: details.expiryTime, status: "unknown",
        reused: true, message: "Status transaksi sedang diverifikasi. Jangan membayar ulang.",
      };
    }
    throw new Error("Transaksi dengan kunci ini sedang diproses atau tidak dapat digunakan kembali.");
  }

  const orderId = paymentOrderId();
  let payment: { id: string; amount: unknown };
  let gatewayTransaction: { id: string };
  let resident: { fullName: string; email: string | null; phone: string | null };
  let invoiceNumber = "";

  try {
    const created = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${input.invoiceId}::uuid FOR UPDATE`;
      const invoice = await tx.invoice.findFirst({
        where: {
          id: input.invoiceId,
          rental: {
            organizationId: input.organizationId,
            residents: { some: { residentId: input.residentId, status: "active" } },
          },
        },
        include: {
          rental: {
            include: {
              residents: {
                where: { residentId: input.residentId, status: "active" },
                include: { resident: { select: { id: true, fullName: true, email: true, phone: true, status: true } } },
                take: 1,
              },
            },
          },
        },
      });
      if (!invoice) throw new Error("Tagihan tidak ditemukan pada akun penghuni ini.");
      if (["draft", "cancelled", "paid"].includes(invoice.status)) throw new Error("Tagihan ini tidak dapat dibayar.");

      const activeAttempt = await tx.paymentGatewayTransaction.findFirst({
        where: { invoiceId: invoice.id, provider: PROVIDER, status: { in: ["creating", "pending", "unknown"] } },
        select: { id: true },
      });
      if (activeAttempt) {
        throw new Error("Masih ada transaksi pembayaran aktif untuk tagihan ini. Selesaikan atau tunggu kedaluwarsa sebelum membuat transaksi baru.");
      }

      const residentRecord = invoice.rental.residents[0]?.resident;
      if (!residentRecord || residentRecord.status !== "active") throw new Error("Akun penghuni tidak aktif.");
      const aggregate = await tx.paymentAllocation.aggregate({
        where: { invoiceId: invoice.id }, _sum: { amount: true, refundedAmount: true },
      });
      const allocated = Number(aggregate._sum.amount?.toString() ?? "0") -
        Number(aggregate._sum.refundedAmount?.toString() ?? "0");
      const outstanding = Math.max(0, Number(invoice.totalAmount.toString()) - allocated);
      const amount = input.requestedAmount ?? outstanding;
      if (!Number.isSafeInteger(amount) || amount <= 0 || amount > outstanding) {
        throw new Error("Nominal pembayaran harus berupa rupiah bulat dan tidak melebihi sisa tagihan.");
      }

      const createdPayment = await tx.payment.create({
        data: {
          organizationId: input.organizationId, residentId: input.residentId,
          paymentNumber: orderId, idempotencyKey: input.idempotencyKey, amount,
          method: input.method === "qris" ? "qris" : "virtual_account",
          status: "pending", notes: `Pembayaran online ${input.method.toUpperCase()} untuk ${invoice.invoiceNumber}`,
        },
      });
      const createdGateway = await tx.paymentGatewayTransaction.create({
        data: {
          paymentId: createdPayment.id, invoiceId: invoice.id, provider: PROVIDER,
          externalReference: orderId, grossAmount: amount, status: "creating",
        },
      });
      return {
        payment: createdPayment, gateway: createdGateway,
        resident: { fullName: residentRecord.fullName, email: residentRecord.email, phone: residentRecord.phone },
        invoiceNumber: invoice.invoiceNumber,
      };
    });
    payment = created.payment;
    gatewayTransaction = created.gateway;
    resident = created.resident;
    invoiceNumber = created.invoiceNumber;
  } catch (error) {
    if ((error as { code?: string })?.code === "P2002") {
      const raced = await prisma.payment.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: { gatewayTransactions: { where: { provider: PROVIDER }, take: 1 } },
      });
      const attempt = raced?.gatewayTransactions[0];
      if (raced && attempt?.invoiceId === input.invoiceId && raced.residentId === input.residentId) {
        const details = corePaymentDetails(attempt.rawResponse);
        return {
          paymentId: raced.id, orderId: attempt.externalReference,
          method: details.paymentType, bank: details.bank, vaNumber: details.vaNumber,
          qrCodeUrl: details.qrCodeUrl, expiresAt: details.expiryTime, reused: true,
        };
      }
    }
    throw error;
  }

  const amount = Number((payment.amount as { toString(): string }).toString());
  const customerDetails = {
    first_name: resident.fullName,
    email: resident.email ?? undefined,
    phone: resident.phone ?? undefined,
  };
  const itemDetails = [{
    id: invoiceNumber.slice(0, 50), price: amount, quantity: 1,
    name: `Pembayaran ${invoiceNumber}`.slice(0, 50),
  }];
  const payload = input.method === "qris"
    ? {
        payment_type: "qris",
        transaction_details: { order_id: orderId, gross_amount: amount },
        customer_details: customerDetails, item_details: itemDetails,
        qris: { acquirer: "gopay" },
        custom_expiry: { expiry_duration: 24, unit: "hour" },
        metadata: { invoice_id: input.invoiceId, resident_id: input.residentId },
      }
    : {
        payment_type: "bank_transfer",
        transaction_details: { order_id: orderId, gross_amount: amount },
        customer_details: customerDetails, item_details: itemDetails,
        bank_transfer: { bank: input.method },
        custom_expiry: { expiry_duration: 24, unit: "hour" },
        metadata: { invoice_id: input.invoiceId, resident_id: input.residentId },
      };

  let definiteProviderRejection = false;
  try {
    const response = await fetch(`${statusApiBase(config.environment)}/v2/charge`, {
      method: "POST",
      headers: {
        Authorization: authorization(config.serverKey),
        "Content-Type": "application/json", Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok && response.status >= 400 && response.status < 500 && response.status !== 429) {
      definiteProviderRejection = true;
    }
    const result = await response.json() as MidtransCoreChargeResponse;
    if (!response.ok || !result.transaction_id || result.transaction_status !== "pending") {
      throw new Error(result.status_message || `Midtrans Core API gagal (${response.status}).`);
    }

    const va = result.va_numbers?.find((entry) => entry.bank === input.method) ?? result.va_numbers?.[0];
    const qrAction = result.actions?.find((entry) => entry.name === "generate-qr-code-v2") ??
      result.actions?.find((entry) => entry.name === "generate-qr-code");
    const details = {
      paymentType: input.method === "qris" ? "qris" : "bank_transfer",
      bank: va?.bank ?? (input.method === "qris" ? null : input.method),
      vaNumber: va?.va_number ?? null,
      qrCodeUrl: input.method === "qris" ? qrAction?.url ?? null : null,
      expiryTime: result.expiry_time ?? null,
    };
    if (input.method === "qris" && !details.qrCodeUrl) {
      throw new Error("Transaksi QRIS dibuat tetapi URL QR tidak tersedia. Hubungi admin sebelum mencoba kembali.");
    }
    if (input.method !== "qris" && !details.vaNumber) {
      throw new Error("Transaksi VA dibuat tetapi nomor Virtual Account tidak tersedia. Hubungi admin sebelum mencoba kembali.");
    }

    await prisma.paymentGatewayTransaction.update({
      where: { id: gatewayTransaction.id },
      data: {
        externalTransactionId: result.transaction_id,
        status: result.transaction_status,
        expiresAt: parseMidtransExpiry(result.expiry_time),
        rawResponse: details,
      },
    });
    return {
      paymentId: payment.id, orderId, method: details.paymentType,
      bank: details.bank, vaNumber: details.vaNumber,
      qrCodeUrl: details.qrCodeUrl, expiresAt: details.expiryTime, reused: false,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Midtrans Core API request gagal.";
    if (definiteProviderRejection) {
      await prisma.$transaction([
        prisma.paymentGatewayTransaction.update({ where: { id: gatewayTransaction.id }, data: { status: "failed" } }),
        prisma.payment.update({ where: { id: payment.id }, data: { status: "failed", notes: message.slice(0, 500) } }),
      ]);
    } else {
      await prisma.paymentGatewayTransaction.update({
        where: { id: gatewayTransaction.id },
        data: { status: "unknown", rawResponse: { uncertainty: message.slice(0, 500) } },
      });
      return {
        paymentId: payment.id, orderId, method: input.method === "qris" ? "qris" : "bank_transfer",
        bank: input.method === "qris" ? null : input.method,
        vaNumber: null, qrCodeUrl: null, expiresAt: null, status: "unknown",
        reused: false, message: "Status transaksi sedang diverifikasi. Jangan membuat pembayaran baru untuk tagihan ini.",
      };
    }
  }
}


export async function getMidtransCoreQrImage(qrCodeUrl: string) {
  const config = getConfig();
  let url: URL;
  try {
    url = new URL(qrCodeUrl);
  } catch {
    throw new Error("URL QRIS dari penyedia tidak valid.");
  }
  const expectedHost = config.environment === "production" ? "api.midtrans.com" : "api.sandbox.midtrans.com";
  if (url.protocol !== "https:" || url.hostname !== expectedHost ||
      !/^\/v[24]\/qris\/[A-Za-z0-9_-]+\/qr-code$/.test(url.pathname)) {
    throw new Error("URL QRIS tidak termasuk endpoint Midtrans yang diizinkan.");
  }
  const response = await fetch(url, {
    redirect: "error",
    headers: { Authorization: authorization(config.serverKey), Accept: "image/png" },
  });
  if (!response.ok) throw new Error(`Gagal mengambil gambar QRIS dari Midtrans (${response.status}).`);
  const contentType = response.headers.get("content-type")?.split(";")[0] ?? "image/png";
  if (contentType !== "image/png") throw new Error("Format gambar QRIS tidak dikenali.");
  return { bytes: Buffer.from(await response.arrayBuffer()), contentType };
}

export type MidtransNotification = {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
  transaction_status: string;
  transaction_id?: string;
  payment_type?: string;
  fraud_status?: string;
  merchant_id?: string;
  settlement_time?: string;
  transaction_time?: string;
  refund_key?: string;
  refund_amount?: string;
  refund_chargeback_id?: string | number;
  bank_confirmed_at?: string;
  refunds?: Array<{
    refund_key?: string;
    refund_amount?: string;
    refund_chargeback_id?: string | number;
    bank_confirmed_at?: string;
  }>;
};

function statusRank(status: string) {
  const ranks: Record<string, number> = {
    pending: 0,
    authorize: 1,
    capture: 2,
    settlement: 3,
    deny: 3,
    cancel: 3,
    expire: 3,
    refund: 4,
    partial_refund: 4,
  };
  return ranks[status] ?? -1;
}

function eventFingerprint(payload: MidtransNotification) {
  return createHash("sha256")
    .update([
      payload.order_id,
      payload.transaction_id ?? "",
      payload.transaction_status,
      payload.status_code,
      payload.gross_amount,
      payload.fraud_status ?? "",
      payload.refund_key ?? "",
      payload.bank_confirmed_at ?? "",
      JSON.stringify(payload.refunds ?? []),
    ].join("|"))
    .digest("hex");
}

function signatureMatches(payload: MidtransNotification, secret: string) {
  const expected = createHash("sha512")
    .update(`${payload.order_id}${payload.status_code}${payload.gross_amount}${secret}`)
    .digest("hex");
  const actual = payload.signature_key ?? "";
  if (!/^[a-f0-9]{128}$/i.test(actual) || actual.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
}

function verifySignature(payload: MidtransNotification, config: MidtransConfig) {
  return signatureMatches(payload, config.signatureSecretKey) ||
    Boolean(config.previousSignatureSecretKey && signatureMatches(payload, config.previousSignatureSecretKey));
}

export async function processMidtransNotification(payload: MidtransNotification) {
  const config = getConfig();
  if (!payload?.order_id || !payload?.status_code || !payload?.gross_amount || !payload?.signature_key) {
    throw new Response("Payload notifikasi Midtrans tidak lengkap.", { status: 400 });
  }
  if (config.merchantId && payload.merchant_id && payload.merchant_id !== config.merchantId) {
    throw new Response("Merchant ID tidak sesuai.", { status: 401 });
  }

  const fingerprint = eventFingerprint(payload);
  let webhook;
  try {
    webhook = await prisma.paymentWebhook.create({
      data: {
        provider: PROVIDER,
        eventId: fingerprint,
        eventType: payload.transaction_status,
        payload: payload as object,
        status: "received",
      },
    });
  } catch (error) {
    if ((error as { code?: string })?.code !== "P2002") throw error;
    webhook = await prisma.paymentWebhook.findUnique({
      where: { provider_eventId: { provider: PROVIDER, eventId: fingerprint } },
    });
    if (!webhook || webhook.status === "processed") return { duplicate: true };
    await prisma.paymentWebhook.update({
      where: { id: webhook.id },
      data: { status: "received", errorMessage: null },
    });
  }

  const signatureValid = verifySignature(payload, config);
  await prisma.paymentWebhook.update({
    where: { id: webhook.id },
    data: { signatureValid, status: signatureValid ? "processing" : "ignored" },
  });
  if (!signatureValid) throw new Response("Signature notifikasi Midtrans tidak valid.", { status: 401 });

  const gateway = await prisma.paymentGatewayTransaction.findFirst({
    where: { provider: PROVIDER, externalReference: payload.order_id },
    include: { payment: true, invoice: true },
  });
  if (!gateway) {
    await prisma.paymentWebhook.update({
      where: { id: webhook.id },
      data: { status: "failed", errorMessage: "Order ID tidak dikenal." },
    });
    throw new Response("Order ID tidak ditemukan.", { status: 404 });
  }
  if (gateway.grossAmount && toMinorAmount(gateway.grossAmount.toString()) !== toMinorAmount(payload.gross_amount)) {
    await prisma.paymentWebhook.update({
      where: { id: webhook.id },
      data: { status: "ignored", errorMessage: "Nominal notifikasi tidak cocok dengan transaksi." },
    });
    throw new Response("Nominal notifikasi tidak sesuai.", { status: 400 });
  }

  const status = payload.transaction_status;
  const successful = payload.status_code === "200" && payload.fraud_status === "accept" &&
    (status === "settlement" || status === "capture");
  const pending = status === "pending" || (status === "capture" && payload.fraud_status === "challenge");
  const failed = status === "deny" || status === "cancel" || (status === "capture" && payload.fraud_status === "deny");
  const expired = status === "expire";

  try {
    await prisma.$transaction(async (tx) => {
      // Serialize notifications for the same payment and all payments targeting
      // the same invoice. This prevents concurrent settlements from allocating
      // against the same stale outstanding balance.
      await tx.$queryRaw`SELECT id FROM payments WHERE id = ${gateway.paymentId}::uuid FOR UPDATE`;
      if (gateway.invoiceId) {
        await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${gateway.invoiceId}::uuid FOR UPDATE`;
      }

      const currentPayment = await tx.payment.findUnique({ where: { id: gateway.paymentId } });
      const currentGateway = await tx.paymentGatewayTransaction.findUnique({ where: { id: gateway.id } });
      if (!currentPayment || !currentGateway) throw new Error("Data transaksi pembayaran tidak ditemukan.");
      const preserveLaterStatus = statusRank(currentGateway.status) > statusRank(status);
      await tx.paymentGatewayTransaction.update({
        where: { id: gateway.id },
        data: {
          externalTransactionId: payload.transaction_id,
          status: preserveLaterStatus ? currentGateway.status : status,
          fraudStatus: payload.fraud_status,
          signatureVerifiedAt: new Date(),
          paidAt: successful ? new Date() : undefined,
        },
      });

    if (successful && currentPayment.status !== "success") {
      await tx.payment.update({
        where: { id: gateway.paymentId },
        data: { status: "success", paidAt: new Date() },
      });

      if (gateway.invoiceId) {
        const invoice = await tx.invoice.findUnique({ where: { id: gateway.invoiceId } });
        if (!invoice) throw new Error("Invoice transaksi tidak ditemukan.");
        const allocationAggregate = await tx.paymentAllocation.aggregate({
          where: { invoiceId: invoice.id },
          _sum: { amount: true, refundedAmount: true },
        });
        const alreadyAllocated = Number(allocationAggregate._sum.amount?.toString() ?? "0") - Number(allocationAggregate._sum.refundedAmount?.toString() ?? "0");
        const outstanding = Math.max(0, Number(invoice.totalAmount.toString()) - alreadyAllocated);
        const paymentAmount = Number(gateway.payment.amount.toString());
        const allocateAmount = Math.min(outstanding, paymentAmount);
        const unallocatedAmount = Math.max(0, paymentAmount - allocateAmount);
        if (allocateAmount > 0) {
          await tx.paymentAllocation.create({
            data: { paymentId: gateway.paymentId, invoiceId: invoice.id, amount: allocateAmount },
          });
        }
        await tx.payment.update({
          where: { id: gateway.paymentId },
          data: { unallocatedAmount },
        });
        const updatedAggregate = await tx.paymentAllocation.aggregate({
          where: { invoiceId: invoice.id },
          _sum: { amount: true, refundedAmount: true },
        });
        const paidAmount = Number(updatedAggregate._sum.amount?.toString() ?? "0") - Number(updatedAggregate._sum.refundedAmount?.toString() ?? "0");
        await tx.invoice.update({
          where: { id: invoice.id },
          data: {
            paidAmount,
            status: paidAmount >= Number(invoice.totalAmount.toString()) ? "paid" : paidAmount > 0 ? "partial" : "unpaid",
          },
        });
      }
    } else if (pending && currentPayment.status === "pending") {
      // No ledger posting for pending/challenge transactions.
    } else if (failed || expired) {
      if (currentPayment.status !== "success") {
        await tx.payment.update({
          where: { id: gateway.paymentId },
          data: { status: expired ? "expired" : "failed" },
        });
      }
    }

      const isRefundNotification = status === "refund" || status === "partial_refund";
      let refundNotificationMatched = false;
      if (isRefundNotification) {
        const refundEntries = payload.refunds?.length
          ? payload.refunds
          : payload.refund_key
            ? [{ refund_key: payload.refund_key, refund_amount: payload.refund_amount, refund_chargeback_id: payload.refund_chargeback_id, bank_confirmed_at: payload.bank_confirmed_at }]
            : [];
        for (const entry of refundEntries) {
          if (!entry.refund_key) continue;
          const refundResult = await applyMidtransRefundNotification(tx, {
            paymentId: gateway.paymentId,
            refundKey: entry.refund_key,
            refundAmount: entry.refund_amount,
            bankConfirmedAt: entry.bank_confirmed_at ?? payload.bank_confirmed_at,
            providerRefundId: entry.refund_chargeback_id == null ? undefined : String(entry.refund_chargeback_id),
            payload: payload as object,
          });
          refundNotificationMatched = refundNotificationMatched || refundResult.matched;
        }
      }
      await tx.paymentWebhook.update({
        where: { id: webhook.id },
        data: {
          status: isRefundNotification && !refundNotificationMatched ? "ignored" : "processed",
          processedAt: new Date(),
          errorMessage: isRefundNotification && !refundNotificationMatched
            ? "Refund notification tidak cocok dengan refund request internal."
            : null,
        },
      });
    });
  } catch (error) {
    await prisma.paymentWebhook.update({
      where: { id: webhook.id },
      data: { status: "failed", errorMessage: error instanceof Error ? error.message.slice(0, 1000) : "Processing error" },
    }).catch(() => undefined);
    throw error;
  }

  return { duplicate: false, orderId: payload.order_id, transactionStatus: status, successful };
}


export type MidtransRefundResponse = {
  status_code?: string;
  status_message?: string;
  transaction_id?: string;
  order_id?: string;
  transaction_status?: string;
  refund_amount?: string;
  refund_key?: string;
  refund_chargeback_id?: string | number;
};

export async function createMidtransRefund(input: {
  orderId: string;
  refundKey: string;
  amount: string;
  reason: string;
}): Promise<MidtransRefundResponse> {
  const config = getConfig();
  const response = await fetch(
    `${statusApiBase(config.environment)}/v2/${encodeURIComponent(input.orderId)}/refund`,
    {
      method: "POST",
      headers: {
        Authorization: authorization(config.serverKey),
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        refund_key: input.refundKey,
        amount: Number(input.amount),
        reason: input.reason,
      }),
    },
  );
  const body = await response.json().catch(() => ({})) as MidtransRefundResponse;
  if (!response.ok) {
    const error = new Error(body.status_message || `Midtrans refund API gagal (${response.status}).`) as Error & { statusCode?: number; response?: unknown };
    error.statusCode = response.status;
    error.response = body;
    throw error;
  }
  return body;
}

export async function getMidtransTransactionStatus(orderId: string) {
  const config = getConfig();
  const response = await fetch(`${statusApiBase(config.environment)}/v2/${encodeURIComponent(orderId)}/status`, {
    headers: { Authorization: authorization(config.serverKey), Accept: "application/json" },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(`Midtrans status check gagal (${response.status}).`);
  return body;
}

/**
 * Recheck pending transactions in case a webhook was delayed or lost.
 * The Get Status response includes the signed transaction fields, so it goes
 * through the same signature/idempotency path as an HTTP notification.
 */
export async function reconcilePendingMidtransTransactions(options?: {
  olderThanMinutes?: number;
  limit?: number;
}) {
  const olderThanMinutes = options?.olderThanMinutes ?? 5;
  const limit = options?.limit ?? 50;
  const cutoff = new Date(Date.now() - olderThanMinutes * 60_000);
  const pending = await prisma.paymentGatewayTransaction.findMany({
    where: { provider: PROVIDER, status: { in: ["pending", "unknown", "creating"] }, createdAt: { lt: cutoff } },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true, externalReference: true },
  });

  const results: Array<{ orderId: string; result: "processed" | "skipped" | "failed"; message?: string }> = [];
  for (const transaction of pending) {
    if (!transaction.externalReference) continue;
    try {
      const status = await getMidtransTransactionStatus(transaction.externalReference) as MidtransNotification & MidtransCoreChargeResponse & {
        payment_type?: string;
      };
      const gateway = await prisma.paymentGatewayTransaction.findFirst({
        where: { provider: PROVIDER, externalReference: transaction.externalReference },
        select: { id: true, rawResponse: true },
      });
      if (gateway) {
        const current = corePaymentDetails(gateway.rawResponse);
        const va = status.va_numbers?.[0];
        const qrAction = status.actions?.find((entry) => entry.name === "generate-qr-code-v2") ??
          status.actions?.find((entry) => entry.name === "generate-qr-code");
        const qrCodeUrl = qrAction?.url ??
          (status.payment_type === "qris" && status.transaction_id
            ? `${statusApiBase(getConfig().environment)}/v2/qris/${encodeURIComponent(status.transaction_id)}/qr-code`
            : current.qrCodeUrl);
        if (!current.vaNumber && !current.qrCodeUrl && (va?.va_number || qrCodeUrl)) {
          await prisma.paymentGatewayTransaction.update({
            where: { id: gateway.id },
            data: {
              rawResponse: {
                paymentType: status.payment_type ?? current.paymentType,
                bank: va?.bank ?? current.bank,
                vaNumber: va?.va_number ?? current.vaNumber,
                qrCodeUrl: qrCodeUrl ?? current.qrCodeUrl,
                expiryTime: status.expiry_time ?? current.expiryTime,
              },
              expiresAt: parseMidtransExpiry(status.expiry_time),
            },
          });
        }
      }
      await processMidtransNotification(status);
      results.push({ orderId: transaction.externalReference, result: "processed" });
    } catch (error) {
      results.push({
        orderId: transaction.externalReference,
        result: "failed",
        message: error instanceof Error ? error.message : "Reconciliation failed",
      });
    }
  }
  return results;
}
