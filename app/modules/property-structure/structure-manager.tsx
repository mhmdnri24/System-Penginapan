import { Form, Link } from "react-router";
import { PageHeader } from "../../components/page-header";
import { Alert, Button, Card, EmptyState, Input, Select } from "../../components/ui";
import type { StructureKind } from "./property-structure.server";

type Item = { id: string; primary: string; name: string; parent: string; detail: string };
type Props = { kind: StructureKind; title: string; items: Item[]; options: { properties: { id: string; code: string; name: string }[]; buildings: { id: string; label: string; propertyId: string }[] }; search: string; canManage: boolean; error?: string | null };
export function StructureManager({ kind, title, items, options, search, canManage, error }: Props) {
  const fields = kind === "buildings" ? ["propertyId", "code", "name"] : kind === "floors" ? ["buildingId", "floorNumber", "name"] : ["propertyId", "name", "description"];
  const labels: Record<string, string> = { propertyId: "Properti", buildingId: "Gedung", code: "Kode gedung", name: kind === "room-types" ? "Nama tipe kamar" : "Nama", floorNumber: "Nomor lantai", description: "Deskripsi" };
  return <div className="space-y-5">
    <PageHeader title={title} description={`Kelola data ${title.toLowerCase()} untuk struktur properti.`} image={null} actions={canManage ? <span className="text-xs text-stone-500">CRUD · Data organisasi aktif</span> : undefined} />
    {error && <Alert tone="danger" title={error} />}
    {canManage && <Card className="space-y-3">
      <div><h2 className="font-bold">Tambah {kind === "buildings" ? "Gedung" : kind === "floors" ? "Lantai" : "Tipe Kamar"}</h2><p className="text-xs text-stone-500 mt-1">Lengkapi data berikut untuk menambahkan master data.</p></div>
      <Form method="post" className="grid gap-3 md:grid-cols-3">
        <input type="hidden" name="_intent" value="create" />
        {fields.map(field => <label key={field} className="space-y-1 text-sm"><span className="font-medium">{labels[field]}</span>
          {field === "propertyId" ? <Select name={field} required defaultValue=""><option value="">Pilih properti</option>{options.properties.map(p=><option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</Select>
          : field === "buildingId" ? <Select name={field} required defaultValue=""><option value="">Pilih gedung</option>{options.buildings.map(b=><option key={b.id} value={b.id}>{b.label}</option>)}</Select>
          : field === "description" ? <textarea name={field} rows={2} className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2" />
          : <Input name={field} type={field === "floorNumber" ? "number" : "text"} required={field !== "name"} min={field === "floorNumber" ? -5 : undefined} max={field === "floorNumber" ? 200 : undefined} />}</label>)}
        <div className="flex items-end"><Button type="submit" disabled={(kind !== "floors" && options.properties.length === 0) || (kind === "floors" && options.buildings.length === 0)}>Tambah data</Button></div>
      </Form>
    </Card>}
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold">Daftar {title}</h2><p className="text-xs text-stone-500">{items.length} data ditemukan</p></div>
        <Form method="get" className="flex gap-2"><Input name="search" defaultValue={search} placeholder="Cari data..." /><Button type="submit" variant="secondary">Cari</Button>{search && <Link to="?" className="soft rounded-full px-4 py-2 text-sm">Reset</Link>}</Form>
      </div>
      {items.length === 0 ? <EmptyState title="Belum ada data" description="Tambahkan data pertama menggunakan formulir di atas." /> :
      <div className="overflow-x-auto rounded-2xl border border-stone-200"><table className="w-full min-w-150 text-sm"><thead className="bg-bg text-xs text-stone-500"><tr><th className="px-4 py-3 text-left">Nama / Kode</th><th className="px-4 py-3 text-left">Induk</th><th className="px-4 py-3 text-left">Ringkasan</th>{canManage && <th className="px-4 py-3 text-right">Aksi</th>}</tr></thead><tbody className="divide-y divide-stone-100">{items.map(item=><tr key={item.id} className="hover:bg-bg/60"><td className="px-4 py-3"><p className="font-semibold">{item.primary}</p>{item.name !== item.primary && <p className="text-xs text-stone-500">{item.name}</p>}</td><td className="px-4 py-3">{item.parent}</td><td className="px-4 py-3 text-stone-500">{item.detail}</td>{canManage && <td className="px-4 py-3"><div className="flex justify-end gap-2"><Link className="soft rounded-full px-3 py-1.5 text-xs font-semibold" to={`?edit=${item.id}`}>Edit</Link><Form method="post"><input type="hidden" name="_intent" value="delete"/><input type="hidden" name="id" value={item.id}/><button className="rounded-full px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50" type="submit">Hapus</button></Form></div></td>}</tr>)}</tbody></table></div>}
    </Card>
    {canManage && (() => { const editing = items.find(item => item.id === new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("edit")); return editing ? <Card className="space-y-3"><div><h2 className="font-bold">Edit {editing.name}</h2><p className="text-xs text-stone-500">Perbarui data dan simpan perubahan.</p></div><Form method="post" className="grid gap-3 md:grid-cols-3"><input type="hidden" name="_intent" value="update"/><input type="hidden" name="id" value={editing.id}/>{fields.map(field=><label key={field} className="space-y-1 text-sm"><span className="font-medium">{labels[field]}</span>{field === "propertyId" ? <Select name={field} defaultValue={options.properties.find(p=>p.name===editing.parent)?.id ?? ""}>{options.properties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</Select> : field === "buildingId" ? <Select name={field} defaultValue={options.buildings.find(b=>editing.parent.includes(b.label.split(" · ")[1] ?? ""))?.id ?? ""}>{options.buildings.map(b=><option key={b.id} value={b.id}>{b.label}</option>)}</Select> : field === "description" ? <textarea name={field} rows={2} defaultValue="" className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2"/> : <Input name={field} defaultValue={field === "code" ? editing.primary : field === "floorNumber" ? editing.primary : editing.name} type={field === "floorNumber" ? "number" : "text"} required={field !== "name"}/>}</label>)}<div className="flex items-end gap-2"><Button type="submit">Simpan perubahan</Button><Link to="." className="soft rounded-full px-4 py-2 text-sm">Batal</Link></div></Form></Card> : null; })()}
  </div>;
}
