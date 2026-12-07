import { getFavorites, putFavorite } from "@/modules/music/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = getFavorites;
export const PUT = putFavorite;
