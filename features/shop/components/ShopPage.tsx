import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { cn } from "@/core/design/ui";
import { Card, CardSkeleton, DevShell, FramedAvatar, NameTag, OwnerTag, PageTitle, ProfileBackground, backgroundClass } from "@/core/shell";
import { getCurrentUser } from "@/features/auth";
import { getLook } from "@/features/profile";
import { getShop } from "../queries";
import { KIND_LABEL, amountText, missing, progress, type Shop, type ShopItem } from "../schema";
import { ItemActions } from "./ItemActions";

const SUBTITLE = "Earn it. Wear it.";

/**
 * /[subject]/shop (owner request 4 Dec 2026): things for the profile, bought with correct answers or
 * minutes of practice. The balance sits top right; what is bought shows on the dashboard profile,
 * the public profile and the leaderboard at once.
 */
export function ShopPage() {
  return (
    <>
      <PageTitle
        title="Shop"
        subtitle={SUBTITLE}
        aside={
          <Suspense fallback={<div className="h-[52px] w-[250px] rounded-[var(--fp-r-card)] border border-hairline bg-paper" aria-busy="true" />}>
            <BalanceLoader />
          </Suspense>
        }
      />
      <Suspense
        fallback={
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <CardSkeleton key={i} className="h-[340px]" />
            ))}
          </div>
        }
      >
        <ItemsLoader />
      </Suspense>
    </>
  );
}

async function BalanceLoader() {
  return <Balance shop={await getShop()} />;
}

async function ItemsLoader() {
  const [shop, user, look] = await Promise.all([getShop(), getCurrentUser(), getLook()]);
  return <Items shop={shop} me={{ name: user.name, initials: user.initials, avatarUrl: look.avatarUrl }} />;
}

type Me = { name: string; initials: string; avatarUrl: string | null };

/** What the student has to spend: top right, as the owner asked. */
function Balance({ shop }: { shop: Shop }) {
  return (
    <div aria-label="Your balance" className="flex items-stretch gap-2 text-left">
      <Coin label="correct answers" value={shop.balance.questions} />
      <Coin label="minutes" value={shop.balance.minutes} />
    </div>
  );
}

function Coin({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-[var(--fp-r-card)] border border-hairline bg-paper px-3.5 py-2">
      <p className="text-[20px] font-extrabold leading-none tabular-nums">{value.toLocaleString("en-US")}</p>
      <p className="mt-1 text-[12px] font-semibold text-graphite">{label}</p>
    </div>
  );
}

function Items({ shop, me, preview = false }: { shop: Shop; me: Me; preview?: boolean }) {
  return (
    <>
      {shop.owner ? (
        <p className="mb-4 flex flex-wrap items-center gap-2 text-[15px] text-ink-soft">
          <OwnerTag /> Everything here is free for you.
        </p>
      ) : null}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {shop.items.map((item) => (
          <li key={item.id}>
            <ItemCard item={item} shop={shop} me={me} preview={preview} />
          </li>
        ))}
      </ul>
      {shop.items.length === 0 ? <p className="text-[15px] text-graphite">Empty shelves. For now.</p> : null}
      <p className="mt-6 max-w-[62ch] text-[14px] text-graphite">
        You pay with what you earned: questions you got right (each counted once) and minutes you practiced, English and Math together. Buying never
        changes your rank. What you wear shows on your profile and on the leaderboard, for everyone.
      </p>
    </>
  );
}

function ItemCard({ item, shop, me, preview }: { item: ShopItem; shop: Shop; me: Me; preview: boolean }) {
  const short = item.owned ? 0 : missing(item, shop.balance);
  return (
    <Card flush className="flex h-full flex-col overflow-hidden">
      <Sample item={item} me={me} />
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <p className="text-[13px] font-semibold text-graphite">{KIND_LABEL[item.kind]}</p>
          <h2 className="text-[20px] font-bold leading-tight">{item.name}</h2>
        </div>
        <p className="text-[15px] font-semibold tabular-nums">
          {item.owned ? <span className="text-graphite">Bought</span> : item.price > 0 ? amountText(item.price, item.currency) : "Free for the owner"}
        </p>
        {short > 0 ? (
          <div className="h-1.5 overflow-hidden rounded-full bg-mist" role="img" aria-label={`${Math.round(progress(item, shop.balance) * 100)}% of the price earned`}>
            <div className="h-full rounded-full bg-pine" style={{ width: `${progress(item, shop.balance) * 100}%` }} />
          </div>
        ) : null}
        <div className="mt-auto pt-1">
          <ItemActions item={item} short={short} preview={preview} />
        </div>
      </div>
    </Card>
  );
}

/** The item on the student's own photo and name, the way others will see it. */
function Sample({ item, me }: { item: ShopItem; me: Me }) {
  const photo = (size: number, ring: boolean) => (
    <span
      className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-mist font-bold text-ink-soft", ring && "ring-2 ring-pine/60")}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.3) }}
    >
      {me.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- small public photo
        <img src={me.avatarUrl} alt="" width={size} height={size} className="h-full w-full object-cover" />
      ) : (
        me.initials
      )}
    </span>
  );
  const stage = (children: ReactNode, className?: string) => (
    <div aria-hidden="true" className={cn("flex h-[168px] items-center justify-center gap-4 border-b border-hairline bg-mist px-5", className)}>
      {children}
    </div>
  );
  if (item.kind === "frame") return stage(<FramedAvatar frame={item.id}>{photo(92, false)}</FramedAvatar>);
  if (item.kind === "name_tag") {
    return stage(
      <>
        {photo(48, true)}
        <span className="min-w-0 font-mono text-[24px] leading-tight">
          <NameTag tag={item.id} compact>
            {me.name}
          </NameTag>
        </span>
      </>,
    );
  }
  return stage(
    <>
      <ProfileBackground background={item.id} />
      {photo(52, true)}
      <span className="min-w-0 truncate font-mono text-[22px] leading-tight text-ink">{me.name}</span>
    </>,
    cn("justify-start", backgroundClass(item.id)),
  );
}

/** Local-only preview with a made-up balance (/dev/pages/shop). Hidden in production. */
export function ShopPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  const shop: Shop = {
    owner: false,
    balance: { questions: 412, minutes: 640 },
    earned: { questions: 812, minutes: 640 },
    items: [
      { id: "deep-blue", kind: "name_tag", name: "Deep blue", price: 400, currency: "questions", owned: true, worn: true },
      { id: "ember-hall", kind: "background", name: "Ember hall", price: 500, currency: "questions", owned: false, worn: false },
      { id: "aurora-ring", kind: "frame", name: "Aurora ring", price: 1800, currency: "minutes", owned: false, worn: false },
      { id: "sample-affordable", kind: "frame", name: "Aurora ring (enough to buy)", price: 600, currency: "minutes", owned: false, worn: false },
    ],
  };
  const me = { name: "Aziza Karimova", initials: "AK", avatarUrl: null };
  return (
    <DevShell>
      <PageTitle title="Shop" subtitle={SUBTITLE} aside={<Balance shop={shop} />} />
      <Items shop={shop} me={me} preview />
      <div className="mt-10">
        <Items shop={{ ...shop, owner: true, balance: { questions: 0, minutes: 0 }, items: shop.items.slice(0, 3).map((i) => ({ ...i, price: 0, owned: false, worn: false })) }} me={me} preview />
      </div>
    </DevShell>
  );
}
