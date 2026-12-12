import {
  ADMIN, APP, SECRET, TOKEN, db, tg, send, esc, mainKb, adminMenu, backBtn,
} from "./core.ts";
import { langMenu, onVoice, onSpeakCallback } from "./speaking.ts";
import {
  statsText, topText, weekText, sendQuiz, broadcast, inviteText, HELP_MSG, HELP_BAN,
} from "./admin.ts";

async function onCallback(cb: any) {
  const id = cb.from.id as number;
  if (cb.data === "sp_lock") {
    await tg("answerCallbackQuery", {
      callback_query_id: cb.id,
      text: "🔒 Avval oldingi darsni kamida 1 ⭐ bilan tugating.",
      show_alert: true,
    });
    return;
  }
  await tg("answerCallbackQuery", { callback_query_id: cb.id });
  if (await onSpeakCallback(cb)) return;

  const chat = cb.message.chat.id;
  const mid = cb.message.message_id;
  const edit = (text: string, extra = {}) =>
    tg("editMessageText", {
      chat_id: chat, message_id: mid, text, parse_mode: "HTML", ...extra,
    });

  if (cb.data === "u_top") return send(chat, await weekText(), mainKb);
  if (cb.data === "u_invite") return send(chat, await inviteText(id));

  if (id !== ADMIN) return;
  if (cb.data === "a_menu") return edit("🛠 <b>Admin panel</b>", adminMenu);
  if (cb.data === "a_stats") return edit(await statsText(), backBtn);
  if (cb.data === "a_top") return edit(await topText(), backBtn);
  if (cb.data === "a_week") return edit(await weekText(), backBtn);
  if (cb.data === "a_help_msg") return edit(HELP_MSG, backBtn);
  if (cb.data === "a_help_ban") return edit(HELP_BAN, backBtn);
}

async function onMessage(m: any) {
  const id = m.from.id as number;
  const chat = m.chat.id as number;
  const text: string = (m.text ?? "").replace(/^(\/\w+)@\w+/, "$1");

  if (m.chat.type !== "private") {
    if (text.startsWith("/quiz") || text.startsWith("/viktorina")) {
      const n = Math.min(Math.max(Number(text.split(/\s+/)[1]) || 3, 1), 10);
      return sendQuiz(chat, n);
    }
    if (text.startsWith("/top")) return send(chat, await weekText());
    return;
  }

  const ex = await db.from("bot_users").select("id,banned").eq("id", id).maybeSingle();
  const isNew = !ex.data;
  if (ex.data?.banned && id !== ADMIN) return;

  const { error } = await db.from("bot_users").upsert({
    id,
    first_name: m.from.first_name ?? "",
    username: m.from.username ?? null,
    last_seen: new Date().toISOString(),
    blocked: false,
  });
  if (error) console.error("DB upsert:", error.message);

  if (m.voice) return onVoice(id, m);

  if (isNew && text.startsWith("/start ref_")) {
    const ref = Number(text.split("ref_")[1]);
    if (ref && ref !== id) {
      await db.from("bot_users").update({ invited_by: ref }).eq("id", id);
      const r = await db.from("bot_users").select("invite_count").eq("id", ref).maybeSingle();
      if (r.data) {
        await db.from("bot_users")
          .update({ invite_count: (r.data.invite_count ?? 0) + 1 }).eq("id", ref);
        await send(ref, `🎉 Do'sting <b>${esc(m.from.first_name ?? "")}</b> havolang orqali qo'shildi!`);
      }
    }
  }

  // do'st duelga chaqirgan havola: /start duel_<id>
  if (text.startsWith("/start duel_")) {
    const did = (text.split("duel_")[1] ?? "").replace(/[^A-Za-z0-9]/g, "");
    return send(
      id,
      `⚔️ <b>Duelga chaqiruv!</b>\n\nDo'stingiz sizni 1v1 duelga chaqirdi. 7 ta savol, kim tez va to'g'ri javob bersa, shu yutadi.\n\nQo'shilish uchun tugmani bosing 👇`,
      {
        reply_markup: {
          inline_keyboard: [[{ text: "⚔️ Duelga qo'shilish", web_app: { url: `${APP}?startapp=duel_${did}` } }]],
        },
      },
    );
  }

  if (text.startsWith("/start")) {
    return send(
      id,
      `👋 Salom, <b>${esc(m.from.first_name ?? "do'st")}</b>!\n\n` +
        `🏆 <b>ZAKOVAT LIGASI</b>ga xush kelibsiz.\n` +
        `Viloyating va tumaning nomidan bilim savollariga javob ber, ball yig' va reytingda yuqoriga chiq!\n\n` +
        `🎙 Yana: ingliz va rus tillarida <b>gapirish darslari</b> (bepul).\n\n` +
        `Boshlash uchun pastdagi tugmalarni bos 👇`,
      mainKb,
    );
  }

  if (text.startsWith("/speaking")) {
    const x = langMenu();
    return send(id, x.text, x.kb);
  }

  if (text.startsWith("/invite")) return send(id, await inviteText(id));

  if (text.startsWith("/profile")) {
    const { data } = await db.from("bot_users")
      .select("created_at,invite_count").eq("id", id).single();
    const { data: sp } = await db.from("speak_progress").select("stars").eq("user_id", id);
    const lessonsDone = (sp ?? []).filter((x: any) => x.stars > 0).length;
    const starSum = (sp ?? []).reduce((a: number, x: any) => a + (x.stars ?? 0), 0);
    const d = data?.created_at ? new Date(data.created_at).toLocaleDateString("ru-RU") : "-";
    return send(
      id,
      `👤 <b>Profil</b>\n\nIsm: ${esc(m.from.first_name ?? "")}\nID: <code>${id}</code>\n` +
        `Qo'shilgan sana: ${d}\nTaklif qilganlar: ${data?.invite_count ?? 0}\n` +
        `🎙 Speaking: ${lessonsDone} dars, ${starSum} ⭐`,
      mainKb,
    );
  }

  if (text.startsWith("/top")) return send(id, await weekText(), mainKb);

  if (text.startsWith("/quiz") || text.startsWith("/viktorina")) {
    const n = Math.min(Math.max(Number(text.split(/\s+/)[1]) || 3, 1), 10);
    return sendQuiz(chat, n);
  }

  if (text.startsWith("/help")) {
    return send(
      id,
      "ℹ️ Buyruqlar:\n/start - boshlash\n/speaking - gapirish darslari\n/profile - profilim\n/top - hafta g'oliblari\n/quiz - tezkor viktorina\n/invite - do'stlarni taklif qilish\n\n👥 Botni guruhga qo'shing va guruhda /quiz yozing!",
      mainKb,
    );
  }

  // ---------- ADMIN ----------
  if (id !== ADMIN) return;

  if (text.startsWith("/admin")) return send(id, "🛠 <b>Admin panel</b>", adminMenu);

  if (text.startsWith("/golib")) {
    const t = await weekText();
    const r = await broadcast(t);
    return send(id, `✅ E'lon yuborildi: ${r.ok}\n❌ Yetmadi: ${r.fail}`);
  }

  if (text.startsWith("/ban") || text.startsWith("/unban")) {
    const un = text.startsWith("/unban");
    const target = Number(text.split(/\s+/)[1]);
    if (!target) return send(id, "ID yozing: <code>/ban 123456789</code>");
    if (target === ADMIN) return send(id, "O'zingizni bloklab bo'lmaydi 🙂");
    const r = await db.from("bot_users").update({ banned: !un }).eq("id", target).select("id");
    if (!r.data?.length) return send(id, "Bunday foydalanuvchi topilmadi.");
    return send(id, un ? `✅ ${target} blokdan chiqarildi.` : `🚫 ${target} bloklandi.`);
  }

  if (text.startsWith("/user")) {
    const target = Number(text.split(/\s+/)[1]);
    if (!target) return send(id, "ID yozing: <code>/user 123456789</code>");
    const { data } = await db.from("bot_users").select("*").eq("id", target).maybeSingle();
    if (!data) return send(id, "Bunday foydalanuvchi topilmadi.");
    return send(
      id,
      `👤 <b>${esc(data.first_name)}</b> ${data.username ? "@" + data.username : ""}\n` +
        `ID: <code>${data.id}</code>\n` +
        `Qo'shilgan: ${new Date(data.created_at).toLocaleString("ru-RU")}\n` +
        `Oxirgi faollik: ${new Date(data.last_seen).toLocaleString("ru-RU")}\n` +
        `Taklif qilgan: ${data.invite_count ?? 0}\n` +
        `Kim taklif qilgan: ${data.invited_by ?? "-"}\n` +
        `Bloklangan: ${data.banned ? "ha" : "yo'q"}`,
    );
  }

  if (text.startsWith("/xabar")) {
    const msg = text.replace("/xabar", "").trim();
    if (!msg) return send(id, "Matn yozing: /xabar Salom hammaga!");
    const r = await broadcast(msg);
    return send(id, `✅ Yuborildi: ${r.ok}\n❌ Yetmadi: ${r.fail}`);
  }
}

Deno.serve(async (req) => {
  try {
    if (!TOKEN) console.error("BOT_TOKEN yo'q");
    const url = new URL(req.url);
    if (url.searchParams.get("s") !== SECRET) {
      console.error("WEBHOOK_SECRET mos emas");
      return new Response("forbidden", { status: 401 });
    }
    const u = await req.json();
    if (u.callback_query) await onCallback(u.callback_query);
    else if (u.message?.from) await onMessage(u.message);
  } catch (e) {
    console.error("XATO:", e);
  }
  return new Response("ok");
});
