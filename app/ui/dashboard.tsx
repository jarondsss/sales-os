import type { ComponentProps } from "react";

// Adapted from shadcn/ui's New York registry. See LICENSE.shadcn.md.
export function Card(props: ComponentProps<"section">) { return <section data-slot="card" {...props} />; }
export function CardHeader(props: ComponentProps<"div">) { return <div data-slot="card-header" {...props} />; }
export function CardTitle(props: ComponentProps<"h2">) { return <h2 data-slot="card-title" {...props} />; }
export function CardDescription(props: ComponentProps<"p">) { return <p data-slot="card-description" {...props} />; }
export function CardContent(props: ComponentProps<"div">) { return <div data-slot="card-content" {...props} />; }
export function CardFooter(props: ComponentProps<"div">) { return <div data-slot="card-footer" {...props} />; }
export function Badge(props: ComponentProps<"span">) { return <span data-slot="badge" {...props} />; }

export function Button({ variant = "default", ...props }: ComponentProps<"button"> & { variant?: "default" | "outline" }) {
  return <button data-slot="button" data-variant={variant} {...props} />;
}

export function Table(props: ComponentProps<"table">) {
  return <div data-slot="table-container"><table data-slot="table" {...props} /></div>;
}
