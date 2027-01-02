import type { Route } from "./+types/portal-qr";
import { requireResidentPortalSession } from "../lib/portal-session.server";
import { prisma } from "../lib/db.server";
import { getMidtransCoreQrImage } from "../modules/billing/integrations/midtrans/midtrans.server";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { resident } = await requireResidentPortalSession(request);
  const gateway = await prisma.paymentGatewayTransaction.findFirst({
    where: {
      paymentId: params.paymentId,
      provider: "midtrans",
      payment: { residentId: resident.id, organizationId: resident.organizationId, method: "qris" },
    },
    select: { rawResponse: true },
  });
  if (!gateway || !gateway.rawResponse || typeof gateway.rawResponse !== "object" || Array.isArray(gateway.rawResponse)) {
    throw new Response("Kode QR tidak ditemukan.", { status: 404 });
  }
  const url = (gateway.rawResponse as Record<string, unknown>).qrCodeUrl;
  if (typeof url !== "string") throw new Response("Kode QR belum tersedia.", { status: 404 });
  try {
    const image = await getMidtransCoreQrImage(url);
    return new Response(new Uint8Array(image.bytes), {
      headers: { "Content-Type": image.contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    throw new Response("Kode QR belum dapat ditampilkan. Muat ulang halaman atau hubungi admin.", { status: 502 });
  }
}
