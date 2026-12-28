import { data, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
 
import { PropertyList } from "./components/property-list";
import { requirePermission } from "../../lib/auth.server";
import {
  listProperties,
  setPropertyStatus,
} from "./services/property-service.server";
import { PropertyDomainError } from "./types/property-types";

type RouteArgs = {
  request: Request;
};

const BASE_PATH = "/properties"; // ganti ke "/properti" jika di routes.ts pakai "properti"

export async function loader({ request }: RouteArgs) {
  const auth = await requirePermission(request, "properties.view");
  const url = new URL(request.url);

  const filters = {
    search: url.searchParams.get("search") ?? "",
    status: url.searchParams.get("status") ?? "all",
    sortBy: url.searchParams.get("sortBy") ?? "createdAt",
    sortDir: url.searchParams.get("sortDir") ?? "desc",
        page: String(Math.max(1, Math.trunc(Number(url.searchParams.get("page"))) || 1)),
    pageSize: String(
      [8, 16, 32].find((n) => n === Number(url.searchParams.get("pageSize"))) ?? 8,
    ),
  };

  const result = await listProperties(
    {
      organizationId: auth.organization.id,
      userId: auth.user.id,
      ipAddress: request.headers.get("x-forwarded-for") ?? undefined,
      userAgent: request.headers.get("user-agent") ?? undefined,
    },
    filters,
  );

  const lastPage = Math.max(1, result.totalPages);
  if (result.page > lastPage) {
    url.searchParams.set("page", String(lastPage));
    throw redirect(`/properti${url.search}`);
  }

  return {
    result,
    filters,
    canCreate: auth.permissions.includes("properties.create"),
    canUpdate: auth.permissions.includes("properties.update"),
    canDelete: auth.permissions.includes("properties.delete"),
  };
}

export async function action({ request }: RouteArgs) {
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  if (intent !== "toggle-status") {
    return data({ ok: false, message: "Aksi tidak dikenal." }, { status: 400 });
  }

  const auth = await requirePermission(request, "properties.delete");
  const propertyId = String(formData.get("propertyId") ?? "");
  const nextStatus =
    formData.get("nextStatus") === "active" ? "active" : "inactive";

  try {
    await setPropertyStatus(
      {
        organizationId: auth.organization.id,
        userId: auth.user.id,
        ipAddress: request.headers.get("x-forwarded-for") ?? undefined,
        userAgent: request.headers.get("user-agent") ?? undefined,
      },
      propertyId,
      nextStatus,
    );

    return {
      ok: true,
      message:
        nextStatus === "active"
          ? "Properti berhasil diaktifkan kembali."
          : "Properti berhasil dinonaktifkan.",
    };
  } catch (err) {
    if (err instanceof PropertyDomainError) {
      return data({ ok: false, message: err.message }, { status: err.status });
    }
    return data(
      { ok: false, message: "Gagal mengubah status properti." },
      { status: 500 },
    );
  }
}

type LoaderData = Awaited<ReturnType<typeof loader>>;
type PropertyRow = LoaderData["result"]["items"][number];

export default function PropertiesIndexRoute() {
  const loaded = useLoaderData<typeof loader>();
  const message = useActionData<{ ok?: boolean; message?: string }>();
  const busy = useNavigation().state !== "idle";
  return <PropertyList {...loaded} message={message} busy={busy} />;
}
