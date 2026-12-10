import { Drop, Warning } from "@phosphor-icons/react/dist/ssr";
import { productApplications, type ProductApplication } from "@/lib/products";

/** How the product is used, as a sign that is hard to miss: like the "sin TACC" seal, but read as a warning. */
export function ApplicationSign({ application, large = false, compactOnMobile = false }: {
  application?: ProductApplication;
  large?: boolean;
  compactOnMobile?: boolean;
}) {
  if (!application) return null;
  const { sign, note } = productApplications[application];
  const SignIcon = application === "piel" ? Warning : Drop;
  const compactClasses = compactOnMobile ? " max-md:mt-2 max-md:w-full max-md:rounded-lg max-md:px-1.5 max-md:py-1" : "";
  return <p className={`p-sign is-${application}${large ? " is-large" : ""}${compactClasses}`}>
    <SignIcon size={large ? 36 : 22} className={compactOnMobile ? "max-md:hidden" : undefined} weight="fill" aria-hidden="true" />
    <span>
      <strong className={compactOnMobile ? "max-md:text-sm" : undefined}>{sign}</strong>
      <small className={compactOnMobile ? "max-md:text-xs" : undefined}>{note}</small>
    </span>
  </p>;
}
