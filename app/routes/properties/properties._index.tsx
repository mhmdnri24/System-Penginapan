import { data, Form, Link, useActionData, useLoaderData, useNavigation } from "react-router";
import { PageHeader } from "../../components/page-header";
import { Alert, Badge, Button, Card, DataTable, Field, Input, Select } from "../../components/ui";
import type { Column } from "../../components/ui/data-table";
import { requirePermission } from "../../lib/auth.server";
import { listProperties, setPropertyStatus } from "./services/property-service.server";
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
    page: url.searchParams.get("page") ?? "1",
    pageSize: url.searchParams.get("pageSize") ?? "8",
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
  const nextStatus = formData.get("nextStatus") === "active" ? "active" : "inactive";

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
    return data({ ok: false, message: "Gagal mengubah status properti." }, { status: 500 });
  }
}

type LoaderData = Awaited<ReturnType<typeof loader>>;
type PropertyRow = LoaderData["result"]["items"][number];

export default function PropertiesIndexRoute() {
  const { result, filters, canCreate, canUpdate, canDelete } = useLoaderData<LoaderData>();
  const actionData = useActionData<{ ok?: boolean; message?: string }>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";

  const columns: Column<PropertyRow>[] = [
    {
      key: "code",
      header: "Code",
      valueGetter: (row) => row.code,
      cell: (row) => (
        <span className="font-mono text-xs font-semibold text-stone-700">{row.code}</span>
      ),
    },
    {
      key: "name",
      header: "Property Name",
      valueGetter: (row) => row.name,
      cell: (row) => (
        <div>
          <Link
            to={`${BASE_PATH}/${row.id}`}
            className="font-semibold text-stone-800 hover:underline"
          >
            {row.name}
          </Link>
          {row.address && <p className="text-xs text-stone-500">{row.address}</p>}
        </div>
      ),
    },
    {
      key: "city",
      header: "City",
      valueGetter: (row) => row.city ?? "",
      cell: (row) => <span className="text-sm text-stone-700">{row.city ?? "-"}</span>,
    },
    {
      key: "province",
      header: "Province",
      valueGetter: (row) => row.province ?? "",
      cell: (row) => <span className="text-sm text-stone-700">{row.province ?? "-"}</span>,
    },
    {
      key: "status",
      header: "Status",
      valueGetter: (row) => row.status,
      cell: (row) => (
        <Badge tone={row.status === "active" ? "mint" : "blush"} dot>
          {row.status === "active" ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    {
      key: "createdAt",
      header: "Created At",
      valueGetter: (row) => new Date(row.createdAt).getTime(),
      cell: (row) => (
        <span className="text-xs text-stone-500">
          {new Date(row.createdAt).toLocaleDateString("id-ID")}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      sortable: false,
      filter: false,
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`${BASE_PATH}/${row.id}`}>
            <Button size="sm" variant="secondary">
              Detail
            </Button>
          </Link>
          {canUpdate && (
            <Link to={`${BASE_PATH}/${row.id}/edit`}>
              <Button size="sm" variant="secondary">
                Edit
              </Button>
            </Link>
          )}
          {canDelete && (
            <Form method="post">
              <input type="hidden" name="intent" value="toggle-status" />
              <input type="hidden" name="propertyId" value={row.id} />
              <input
                type="hidden"
                name="nextStatus"
                value={row.status === "active" ? "inactive" : "active"}
              />
              <Button
                size="sm"
                variant={row.status === "active" ? "danger" : "secondary"}
                type="submit"
                disabled={busy}
              >
                {row.status === "active" ? "Deactivate" : "Reactivate"}
              </Button>
            </Form>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manajemen Properti"
        description="Kelola daftar properti kost, status operasional, dan konfigurasi billing."
        actions={
          canCreate ? (
            <Link to={`/properti/baru`}>
              <Button>Tambah Properti</Button>
            </Link>
          ) : undefined
        }
      />

      {actionData?.message && (
        <Alert tone={actionData.ok ? "success" : "danger"} title={actionData.message} />
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs text-stone-500">Total Properti</p>
          <p className="mt-1 text-2xl font-bold text-brand">
            {result.statistics.totalProperties}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-stone-500">Aktif</p>
          <p className="mt-1 text-2xl font-bold text-stone-800">
            {result.statistics.activeProperties}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-stone-500">Gedung</p>
          <p className="mt-1 text-2xl font-bold text-stone-800">
            {result.statistics.totalBuildings}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-stone-500">Kamar Aktif</p>
          <p className="mt-1 text-2xl font-bold text-stone-800">
            {result.statistics.activeRooms}
          </p>
        </Card>
      </div>

      <Card>
        <Form method="get" className="grid gap-4 items-end md:grid-cols-4">
          <Field label="Pencarian">
            <Input
              name="search"
              defaultValue={filters.search}
              placeholder="Kode, nama, kota..."
            />
          </Field>
          <Field label="Status">
            <Select name="status" defaultValue={filters.status}>
              <option value="all">Semua</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
          <Field label="Urutkan">
            <Select name="sortBy" defaultValue={filters.sortBy}>
              <option value="createdAt">Tanggal Dibuat</option>
              <option value="code">Code</option>
              <option value="name">Name</option>
              <option value="city">City</option>
              <option value="status">Status</option>
            </Select>
          </Field>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              Terapkan
            </Button>
            <Link to={BASE_PATH}>
              <Button type="button" variant="secondary">
                Reset
              </Button>
            </Link>
          </div>
        </Form>
      </Card>

      <Card padded={false} className="overflow-hidden">
        <div className="p-5 pb-2">
          <h2 className="font-bold text-brand">Daftar properti</h2>
          <p className="mt-1 text-xs text-stone-500">
            {result.total} properti ditemukan pada organisasi ini.
          </p>
        </div>
        <div className="p-4 pt-2">
          <DataTable
            columns={columns}
            data={result.items}
            getRowId={(row) => row.id}
            pageSize={result.pageSize}
            itemLabel="properti"
            minWidth={900}
          />
        </div>
      </Card>
    </div>
  );
}