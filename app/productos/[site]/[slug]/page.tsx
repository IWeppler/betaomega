import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, ImageSquare } from "@phosphor-icons/react/dist/ssr";
import { productDisplayName, youtubeEmbed } from "@/lib/products";
import { listApprovedComments } from "@/modules/voices/server";
import { VoiceComments, VoiceDetail } from "@/modules/voices/ui/public";
import { ApplicationSign } from "../application-sign";
import { getProducts, productSite } from "../brand";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ site: string; slug: string }> };

async function find(params: Props["params"]) {
  const site = await productSite(params);
  if (!site) return {};
  const { slug } = await params;
  return { site, product: (await getProducts(site)).find(p => p.slug === slug) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { site, product } = await find(params).catch(() => ({ site: undefined, product: undefined }));
  if (!site || !product) return {};
  const title = productDisplayName(product, site.products?.waterDetails);
  const description = product.description.replace(/\s+/g, " ").slice(0, 200);
  const images = [product.image ? { url: product.image, alt: product.name } : { url: site.products?.og ?? "/og", width: 1200, height: 630, alt: site.name }];
  return {
    title,
    description,
    alternates: { canonical: `/${product.slug}` },
    openGraph: { title, description, url: `/${product.slug}`, type: "article", siteName: site.name, locale: "es_AR", images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function ProductPage({ params }: Props) {
  let found;
  try { found = await find(params); } catch (error) {
    console.error("[productos/slug] read failed:", error);
    return <main className="p-page"><p className="p-empty" role="alert">No se pudo cargar esta página. Intentá de nuevo en unos minutos.</p></main>;
  }
  const { site, product } = found;
  if (!site?.products || !product) notFound();
  if (site.products.landing === "news") {
    // Approved comments; before schema.sql creates the table (or if it fails) the page shows none instead of breaking.
    const comments = await listApprovedComments(site.id, product.id).catch((error: unknown) => {
      console.warn("[voices] no se pudieron leer los comentarios:", error instanceof Error ? error.message : error);
      return [];
    });
    return <VoiceDetail siteId={site.id} siteName={site.name} voice={product} descriptionLabel={site.products.descriptionLabel}
      below={<VoiceComments siteId={site.id} voiceId={product.id} comments={comments.map(({ id, name, body, createdAt }) => ({ id, name, body, createdAt }))} />} />;
  }
  const video = product.video ? youtubeEmbed(product.video) : null;
  return <main className="p-page">
    <nav className="p-back" aria-label="Volver"><Link href="/" className="underline"><ArrowLeft size={18} aria-hidden="true" />{site.name}</Link></nav>
    <article className="p-detail">
      <div className={site.products.waterDetails && product.image ? "p-photo is-large aspect-auto!" : "p-photo is-large"}>
        {product.image
          ? site.products.waterDetails
            // Uploaded photos have no stored dimensions. Let the browser use their intrinsic proportions.
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={product.image} alt={product.name} decoding="async" className="block h-auto w-full" />
            : <Image src={product.image} alt={product.name} fill sizes="(max-width: 860px) 100vw, 560px" unoptimized priority />
          : <ImageSquare size={64} aria-hidden="true" />}
      </div>
      <div className="p-info">
        <h1 className="p-title">{productDisplayName(product, site.products.waterDetails)}</h1>
        <ApplicationSign application={product.application} large />
        {video && <div className="mt-6 aspect-video w-full max-w-prose overflow-hidden rounded-card bg-black">
          {/* Embedded, not linked: the privacy-enhanced player sets no cookies until it is played, and loads only when scrolled near. */}
          <iframe className="size-full border-0" src={video} title={`Video: ${product.name}`} loading="lazy" referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />
        </div>}
        <section>
          <h2>{site.products.descriptionLabel}</h2>
          {product.description.split(/\n+/).map((paragraph, n) => <p key={n}>{paragraph}</p>)}
        </section>
        <section>
          <h2>{site.products.keywordsLabel ?? "Para qué sirve"}</h2>
          <ul className="p-keywords">
            {product.keywords.map(keyword => <li key={keyword}><Link href={`/?q=${encodeURIComponent(keyword)}`}><Check size={18} weight="bold" aria-hidden="true" />{keyword}</Link></li>)}
          </ul>
        </section>
      </div>
    </article>
  </main>;
}
