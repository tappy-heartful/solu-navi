import "server-only";
import { adminDb } from "@/lib/firebase-admin";
import * as utils from "@/lib/functions";
import { Genre, Score, EventWithSetlist, DefaultInstrumentConfigDoc } from "@/lib/firestore/types";
import { toPlainObject } from "@/lib/firestore/utils";
import defaultGenres from "@/data/master/genres.json";
import { DEFAULT_DEFAULT_INSTRUMENT_CONFIGS } from "@/lib/firestore/constants";
import { unstable_cache } from "next/cache";

/**
 * 全譜面データを取得（サーバーサイド専用）
 */
export async function getScoresServer(): Promise<Score[]> {
  try {
    const snap = await adminDb.collection("scores").orderBy("createdAt", "desc").get();
    return snap.docs.map((doc) => {
      const data = toPlainObject(doc) as Record<string, any>;
      return {
        id: doc.id,
        ...data,
        youtubeId: utils.extractYouTubeId(data.referenceTrack || ""),
      } as Score;
    });
  } catch (err) {
    console.error("[getScoresServer] Error:", err);
    return [];
  }
}

/**
 * 特定の譜面データをIDで取得（サーバーサイド専用）
 */
export async function getScoreServer(scoreId: string): Promise<Score | null> {
  try {
    const docSnap = await adminDb.collection("scores").doc(scoreId).get();
    if (!docSnap.exists) return null;

    const data = toPlainObject(docSnap) as Record<string, any>;
    return {
      id: docSnap.id,
      ...data,
      youtubeId: utils.extractYouTubeId(data.referenceTrack || ""),
    } as Score;
  } catch (err) {
    console.error("[getScoreServer] Error:", err);
    return null;
  }
}

/**
 * ジャンル一覧を取得（マスタから最新を取得）
 * Firestore の "genres" コレクションから最新データを取得し、order順でソート。
 * マスタ未登録時は defaultGenres にフォールバック。
 */
export async function getGenresServer(): Promise<Genre[]> {
  try {
    const snapshot = await adminDb.collection("genres").get();
    if (!snapshot.empty) {
      const genres = snapshot.docs.map((doc) => {
        const data = (toPlainObject(doc.data()) || {}) as Record<string, any>;
        return {
          ...data,
          id: doc.id,
        } as Genre;
      });
      return genres.sort((a, b) => (Number(a.order) || 999) - (Number(b.order) || 999));
    }
  } catch (err) {
    console.warn("[getGenresServer] Failed to fetch genres from Firestore, falling back to default:", err);
  }
  return defaultGenres as Genre[];
}

/**
 * セットリストが存在する今後のイベントを取得（サーバーサイド専用）
 */
export async function getUpcomingEventsWithSetlistServer(): Promise<EventWithSetlist[]> {
  try {
    const today = new Date().toISOString().split("T")[0].replace(/-/g, ".");
    const snap = await adminDb
      .collection("events")
      .where("date", ">=", today)
      .orderBy("date", "asc")
      .get();

    return snap.docs
      .map((doc) => {
        const data = doc.data();
        const scoreIds = (data.setlist || []).flatMap(
          (item: { songIds?: string[] }) => item.songIds || []
        );
        return {
          id: doc.id,
          title: data.title,
          date: data.date,
          scoreIdsInSetlist: scoreIds,
        };
      })
      .filter((e) => e.scoreIdsInSetlist.length > 0);
  } catch (err) {
    console.error("[getUpcomingEventsWithSetlistServer] Error:", err);
    return [];
  }
}

export type MediaSelectItem = {
  id: string;
  title: string;
  date: string;
};

/**
 * メディア一覧を取得（譜面・イベント選択肢用）
 */
export async function getMediasForSelectServer(): Promise<MediaSelectItem[]> {
  try {
    const snap = await adminDb.collection("medias").orderBy("date", "desc").get();
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: data.title || "",
        date: (data.date || "").replace(/-/g, "."),
      };
    });
  } catch (err) {
    console.error("[getMediasForSelectServer] Error:", err);
    return [];
  }
}

/**
 * 紐づく単一メディア情報を取得
 */
export async function getLinkedMediaServer(
  mediaId?: string
): Promise<{ id: string; title: string; date: string } | null> {
  if (!mediaId) return null;
  try {
    const docSnap = await adminDb.collection("medias").doc(mediaId).get();
    if (!docSnap.exists) return null;
    const data = docSnap.data() || {};
    return {
      id: docSnap.id,
      title: data.title || "",
      date: (data.date || "").replace(/-/g, "."),
    };
  } catch (err) {
    console.error("[getLinkedMediaServer] Error:", err);
    return null;
  }
}

/**
 * デフォルト楽器編成マスタを取得（サーバーサイド専用）
 */
export async function getDefaultInstrumentConfigsServer(): Promise<DefaultInstrumentConfigDoc[]> {
  try {
    const snap = await adminDb.collection("defaultInstrumentConfigs").get();
    if (!snap.empty) {
      return snap.docs.map((d) => ({
        ...toPlainObject(d.data()),
        id: d.id,
      })) as DefaultInstrumentConfigDoc[];
    }
  } catch (err) {
    console.error("[getDefaultInstrumentConfigsServer] Error:", err);
  }
  return [...DEFAULT_DEFAULT_INSTRUMENT_CONFIGS];
}
