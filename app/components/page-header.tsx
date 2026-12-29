const imageUrl = 'https://cf.bstatic.com/xdata/images/hotel/max1024x768/689717211.jpg?k=ed5b3098189d393a0a1ed62d5f75d2a69f6f25ec07a60bf7c6995894a0f24d96&o=';

type Props = {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  image?: string;
  
};

export function PageHeader({ title, description, actions, image = imageUrl }: Props) {
  const heading = (
    <div className="flex w-full flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className={`text-3xl font-medium ${image ? "text-white" : ""}`}>{title}</h1>
        {description && (
          <p className={`mt-1 text-sm ${image ? "text-white/90" : "text-stone-600"}`}>{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );

  if (!image) return heading;

  return (
    <header className="overflow-hidden rounded-3xl border border-stone-200 bg-surf">
      <div className="relative isolate flex h-48 items-end p-5 md:h-52 md:p-7">
        <img src={image} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-stone-900/75 via-stone-900/35 to-transparent" />
        {heading}
      </div> 
    </header>
  );
}