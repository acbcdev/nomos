import * as React from "react";
import { cn } from "cn";

// Panel of the business screens. It also dresses the plain headings, paragraphs, forms and
// native controls placed inside it, so screens only write markup.
function Card({
  as: Tag = "section",
  className,
  ...props
}: Omit<React.ComponentProps<"section">, "onSubmit"> & {
  as?: "section" | "form";
  onSubmit?: React.ComponentProps<"form">["onSubmit"];
}) {
  const Component = Tag as "section";
  return (
    <Component
      data-slot="card"
      className={cn(
        "my-4 rounded-lg border border-border bg-card p-[clamp(20px,4vw,32px)]",
        "[&>h2]:flex [&>h2]:items-center [&>h2]:gap-2.5 [&>h2]:font-serif [&>h2]:text-[clamp(22px,3vw,28px)] [&>h2]:leading-[1.2] [&>h2]:font-normal [&>h2]:tracking-[-0.01em]",
        "[&>p]:mt-2 [&>p]:mb-5 [&_form]:mt-5",
        "**:data-[slot=field-group]:grid **:data-[slot=field-group]:gap-[18px] **:data-[slot=field]:gap-[7px] **:data-[slot=field-label]:font-[650]",
        "[&_select]:min-h-[46px] [&_select]:w-full [&_select]:rounded-[10px] [&_select]:border [&_select]:border-input [&_select]:bg-card [&_select]:px-3 [&_select]:py-2.5 [&_select]:text-foreground",
        "[&_small]:block [&_small]:text-[12px] [&_small]:leading-normal [&_small]:text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

// Title block on the left, optional actions on the right.
function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "mb-[22px] flex flex-wrap items-start justify-between gap-3",
        "[&>div]:flex [&>div]:items-center [&>div]:gap-3",
        "[&>div:first-child]:flex-col [&>div:first-child]:items-start [&>div:first-child]:gap-0.5",
        "[&>div:last-child]:flex-wrap [&>div:last-child]:justify-end",
        "[&_h2]:flex [&_h2]:items-center [&_h2]:gap-2.5 [&_h2]:font-serif [&_h2]:text-[clamp(22px,3vw,28px)] [&_h2]:leading-[1.2] [&_h2]:font-normal [&_h2]:tracking-[-0.01em] [&_h2_svg]:size-[22px]",
        "max-[541px]:[&>[data-slot=button]]:w-full",
        className,
      )}
      {...props}
    />
  );
}

function CardEyebrow({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("mb-[7px] text-muted-foreground", className)} {...props} />;
}

// One record inside a Card list.
function ItemCard({
  as: Tag = "article",
  className,
  ...props
}: React.ComponentProps<"article"> & { as?: "article" | "div" }) {
  const Component = Tag as "article";
  return (
    <Component
      data-slot="item-card"
      className={cn("rounded-2xl border border-border p-4", className)}
      {...props}
    />
  );
}

export { Card, CardHeader, CardEyebrow, ItemCard };
