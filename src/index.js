import crypto from "node:crypto";
import { getAddressSchedule, closeDtekResources } from "./dtekApi.js";
import { renderStatusCard } from "./renderer.js";
import { buildCaption } from "./caption.js";
import { sendTelegramNotification, checkTelegramChat } from "./telegram.js";
import { getUpcomingReminders } from "./reminders.js";
import { getUpcomingPolls } from "./polls.js";
import {
  sendOutageReminder,
  wasReminderSent,
  markReminderSent,
  getReminderTipIndex,
  sendPowerPoll,
  wasPollSent,
  markPollSent,
} from "./telegram.js";
function parseTargets() {
  const raw = process.env.TARGETS;
  if (!raw) throw new Error("Не задано змінну TARGETS (список адрес у форматі JSON).");

  let targets;
  try {
    targets = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Не вдалося розібрати TARGETS як JSON: ${error.message}`);
  }

  if (!Array.isArray(targets) || targets.length === 0) {
    throw new Error("TARGETS має бути непорожнім масивом адрес.");
  }

  return targets.map((target, index) => {
    const required = ["name", "city", "street", "house"];
    for (const field of required) {
      if (!target[field] || String(target[field]).trim() === "") {
        throw new Error(`У TARGETS[${index}] не заповнено поле «${field}».`);
      }
    }
    return {
      ...target,
      id: target.id || `address_${index + 1}`,
      thread_id: target.thread_id != null ? target.thread_id : null,
    };
  });
}

function createScheduleHash(scheduleData) {
  const groups = [...(scheduleData.groups || [])].sort();
  const data = scheduleData.fact?.data || {};

  const payload = {
    groups,
    data: Object.keys(data).sort().map(date => ({
      date,
      groups: groups.map(group => ({
        group,
        hours: data[date]?.[group] || null
      }))
    }))
  };

  return crypto.createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}
async function runCheck() {
  console.log(`\n🚀 [${new Date().toLocaleString("uk-UA", { timeZone: "Europe/Kyiv" })}] Запуск перевірки графіків ДТЕК КРЕМ`);

  const cleanEnv = (val) => val ? String(val).trim().replace(/^['"]|['"]$/g, '') : undefined;
  const token = cleanEnv(process.env.TELEGRAM_BOT_TOKEN);
  const chatId = cleanEnv(process.env.TELEGRAM_CHAT_ID);
  const targets = parseTargets();

  console.log(`📍 Адрес у списку: ${targets.length}`);

  const failures = [];
  let telegramReady = Boolean(token && chatId);
  if (telegramReady) {
    try {
      const chat = await checkTelegramChat({ token, chatId });
      console.log(`💬 Telegram-чат: ${chat.title || chat.username || chat.id} (${chat.type})`);
    } catch (error) {
      telegramReady = false;
      console.error(`❌ Telegram недоступний: ${error.message}`);
      console.error("ℹ️ Картки буде згенеровано локально, але надсилання пропущено.");
      failures.push({ target: "Telegram", error: error.message });
    }
  } else {
    console.warn("⚠️ TELEGRAM_BOT_TOKEN або TELEGRAM_CHAT_ID не задані — картки буде лише збережено локально.");
  }

  try {
    for (const target of targets) {
      console.log("\n────────────────────────────────────────");
      console.log(`🔍 Обробка адреси: ${target.name} (${target.city}, ${target.street}, ${target.house})`);

      try {
        const scheduleData = await getAddressSchedule(target);
        const reminders = getUpcomingReminders(scheduleData);
        console.log(`⏰ Знайдено нагадувань: ${reminders.length}`);
        
const polls = getUpcomingPolls(scheduleData);
if (process.env.FORCE_POLL === "true") {
  polls.length = 0;
  polls.push({
    id: `manual-${process.env.GITHUB_RUN_ID}`,
    type: "manual",
    time: 0
  });
}

console.log(`📊 Знайдено опитувань: ${polls.length}`);



        
for (const reminder of reminders) {
  const formatTime = (minutes) =>
    `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

  const cozyTips = [
  "🍊 Ще 30 хвилин світла! Наріжте мандаринок, заваріть какао і загорніться в плед. Святковий настрій від розеток не залежить.",
  "🔋 За пів години світло піде відпочивати. Саме час поставити на зарядку телефони, павербанки й ліхтарики, поки розетки ще працюють.",
  "🐈 Ще пів години світла. Після цього кіт знову бачитиме в темряві краще за вас і точно цим скористається.",
  "🛗 Через пів години вимкнуть світло. Якщо збираєтеся виходити, краще зробіть це зараз, або одразу спускайтеся сходами. Не ризикуйте застрягнути в ліфті.",
  "🎁 До відключення 30 хвилин. Чудова нагода загорнути подарунки, поки ще видно, де скотч, а де ножиці.",
  "☕️ Ще 30 хвилин зі світлом! Закип'ятіть чайник і залийте окріп у термос. Гарячий чай у темряві смакує особливо.",
  "🧘 Ще 30 хвилин світла. Далі за розкладом медитація в темряві, цифровий детокс і пошук шкарпетки на дотик.",
  "💧 Світла не буде вже за 30 хвилин. Наберіть трохи води про запас, бо на верхніх поверхах тиск може впасти.",
  "🎄 За пів години світло вимкнуть. Встигніть помилуватися гірляндою, а потім вона відпочине разом із нами.",
  "🍲 За пів години відключення. Встигніть розігріти вечерю чи приготувати щось на потім, щоб ніхто не лишився голодним.",
  "🔦 Світло піде за пів години. Ліхтарик краще знайти зараз, бо шукати його в темряві з ліхтариком на телефоні, який сів, так собі квест.",
  "🧦 Світло вимкнуть за пів години. Дістаньте теплі шкарпетки й светр, поки квартира ще не встигла охолонути.",
  "❄️ Світло піде за пів години. Час зарядити павербанк, а на ялинку повісити гірлянду на батарейках. Хай свято світить навіть у темряві ✨",
  "🔌 До відключення лишилось пів години. Вимкніть із розеток чутливу техніку, щоб її не пошкодив стрибок напруги, коли світло повернеться.",
  "😎 За пів години світло вимкнуть. Хто не встиг подивитися серію, той завтра дізнається спойлери від сусідів.",
  "🕯️ Ще 30 хвилин світла. Покладіть ліхтарик чи LED-свічку на видне місце, щоб потім не шукати їх наосліп.",
  "⛄️ За пів години світла не буде. Зігрійтеся чаєм, увімкніть LED-свічку і напишіть листа Святому Миколаю. Нехай ваші бажання здійснюються навіть у темряві 💫",
  "📺 За 30 хвилин вимкнуть світло. Завантажте серіал, книжку чи подкаст на телефон, щоб у темряві не було нудно.",
  "🍳 За 30 хвилин відключення. Якщо збиралися посмажити яєчню, саме час. Свічкою її не дожарити, ми перевіряли.",
  "🤗 Ще 30 хвилин зі світлом. Зазирніть до сусідів похилого віку, чи все в них готово. Разом ми й без світла дамо раду 💛"
];
const randomTip = cozyTips[getReminderTipIndex(target.id) % cozyTips.length];

  
const reminderText = [
  randomTip,
  "",
  "⏰ До планового відключення залишилося близько 30 хвилин.",
  "",
  `🔴 Без світла з: ${formatTime(reminder.start)}`,
  `🟢 Орієнтовно до: ${formatTime(reminder.end)}`,
].join("\n");


  console.log(`⏰ Підготовлено нагадування: ${reminder.id}`);
  
if (telegramReady && !wasReminderSent(target.id, reminder.id)) {
  const result = await sendOutageReminder({
    token,
    chatId,
    threadId: target.thread_id,
    text: reminderText,
  });

  if (result?.ok) {
    markReminderSent(target.id, reminder.id);
    console.log(`✅ Нагадування надіслано: ${reminder.id}`);
  }
}

}

        const scheduleHash = createScheduleHash(scheduleData);
        const photoPath = await renderStatusCard(target, scheduleData, {
          alertMessage: scheduleData.alertMessage,
          currentOutage: scheduleData.currentOutage,
        });

        if (telegramReady) {
          const caption = buildCaption(target, scheduleData);
          await sendTelegramNotification({
            token,
            chatId,
            threadId: target.thread_id,
            targetId: target.id,
            photoPath,
            caption,
            scheduleHash,
          });
        } else {
          console.log(`ℹ️ [${target.name}] Telegram вимкнено — картку збережено: ${photoPath}`);
        }

        for (const poll of polls) {
  if (!telegramReady || wasPollSent(target.id, poll.id)) {
    continue;
  }

  const time = `${String(Math.floor(poll.time / 60)).padStart(2, "0")}:${String(poll.time % 60).padStart(2, "0")}`;

  const isOff = poll.type === "off";

const question = poll.type === "manual"
  ? "💡 Чи є зараз світло у вашій квартирі?"
  : isOff
    ? `⚡ За графіком о ${time} мали вимкнути світло. Світло зникло?`
    : `💡 За графіком о ${time} мали увімкнути світло. Світло з'явилося?`;
const options = isOff
  ? ["🔴 Так, світла немає", "🟢 Ні, світло є", "👀 Переглянути результати"]
  : ["🟢 Так, світло є", "🔴 Ні, світла немає", "👀 Переглянути результати"];

  const result = await sendPowerPoll({
    token,
    chatId,
    threadId: target.thread_id,
    question,
    options,
  });

  if (result?.ok) {
    markPollSent(target.id, poll.id);
    console.log(`✅ Опитування надіслано: ${poll.id}`);
  }
}
      } catch (error) {
        failures.push({ target: target.name, error: error.message });
        console.error(`❌ Помилка для «${target.name}»: ${error.message}`);
      }
    }
  } finally {
    await closeDtekResources();
  }

  console.log("\n════════════════════════════════════════");
  if (failures.length) {
    console.error(`⚠️ Завершено з помилками: ${failures.length}`);
    for (const failure of failures) {
      console.error(`   • ${failure.target}: ${failure.error}`);
    }
    return false;
  } else {
    console.log(`🏁 Готово. Успішно оброблено адрес: ${targets.length}`);
    return true;
  }
}

async function main() {
  const isLoopMode = process.argv.includes("--loop") || process.env.LOOP === "true";
  const intervalMinutes = Number(process.env.CHECK_INTERVAL_MINUTES || 30);

  if (!isLoopMode) {
    const success = await runCheck();
    if (!success) process.exitCode = 1;
    return;
  }

  console.log(`🔄 Бот запущений у безперервному режимі (петля). Інтервал: ${intervalMinutes} хв.`);
  
  while (true) {
    try {
      await runCheck();
    } catch (error) {
      console.error(`💥 Критична помилка циклу: ${error.message}`);
    }

    console.log(`⏳ Наступна перевірка через ${intervalMinutes} хв... (${new Date(Date.now() + intervalMinutes * 60000).toLocaleTimeString("uk-UA", { timeZone: "Europe/Kyiv" })})`);
    await new Promise((resolve) => setTimeout(resolve, intervalMinutes * 60000));
  }
}

main().catch((error) => {
  console.error(`💥 Критична помилка: ${error.message}`);
  process.exitCode = 1;
});
