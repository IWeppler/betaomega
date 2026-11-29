import "server-only";

// Server facade over the products store (lib/product-store.ts): what a module needs to check a product exists and is public. readProducts
// also brings drafts: only for the panel, behind a session.
export { listPublishedProducts, readProducts } from "@/lib/product-store";
