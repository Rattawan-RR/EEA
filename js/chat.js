/* =====================================================================
   Bubble Rescue — js/chat.js
   หน้าที่ : ระบบแชตสด (Live Chat) แยกห้องคุย เก็บข้อมูลลง Supabase (chat_messages)
   เชื่อมโยง :
     - ถูกโหลดหลัง js/game_bubble.js และถูกเรียกใช้งานโดย js/app.js (loadChat, stopChat, refreshChatIdentity)
     - เรียกใช้ App, openPicker จาก js/app.js และ $, $$, esc, store, Sound, LocalBackend จาก js/core.js
     - ใช้สคีมา database/07_live_chat.sql (ตาราง chat_messages + Supabase Realtime)
   ===================================================================== */
'use strict';

const CHAT_ROOMS = [
  { id: 'global', label: 'ห้องรวม' },
  { id: 'meadow', label: 'ด่าน 1 · ทุ่งซากุระ' },
  { id: 'sunset', label: 'ด่าน 2 · เนินเขายามเย็น' }
];

const CHAT_SETUP_SQL = `-- =====================================================================
--  Bubble Rescue (กลุ่ม EEA) : ไฟล์ 07 : ระบบแชตสด (Live Chat)
--  วิธีใช้ : Supabase -> SQL Editor -> New query -> วางไฟล์นี้ทั้งไฟล์ -> Run
--  หมายเหตุ : ออกแบบให้รันซ้ำได้อย่างปลอดภัย (idempotent) และไม่กระทบตารางเดิม
-- =====================================================================

create table if not exists chat_messages (
  message_id       bigint generated always as identity primary key,
  player_id        int references players(player_id) on delete set null,
  sender_name      varchar(40)  not null check (length(trim(sender_name)) > 0),
  sender_username  varchar(20)  check (sender_username is null or sender_username ~ '^[a-z0-9_]{3,20}$'),
  room             varchar(24)  not null default 'global' check (room ~ '^[a-z0-9_-]{1,24}$'),
  message          varchar(300) not null check (length(trim(message)) > 0),
  created_at       timestamptz  not null default now()
);

create index if not exists idx_chat_messages_room_created
  on chat_messages (room, created_at desc, message_id desc);

comment on table  chat_messages                  is 'ข้อความแชตสดของผู้เล่น';
comment on column chat_messages.message_id       is 'รหัสข้อความ (PK)';
comment on column chat_messages.player_id        is 'ผู้เล่นที่ส่งข้อความ (FK → players, ถ้าลบผู้เล่นให้คงข้อความไว้เป็น null)';
comment on column chat_messages.sender_name      is 'ชื่อที่แสดงของผู้ส่งข้อความ';
comment on column chat_messages.sender_username  is 'ชื่อผู้ใช้ของผู้ส่ง (ถ้าเลือกจากตาราง players)';
comment on column chat_messages.room             is 'ห้องแชต เช่น global, meadow, sunset';
comment on column chat_messages.message          is 'ข้อความแชต (1-300 ตัวอักษร)';
comment on column chat_messages.created_at       is 'วันเวลาที่ส่งข้อความ';

alter table chat_messages enable row level security;

revoke all on chat_messages from anon, authenticated;
grant select, insert on chat_messages to anon, authenticated;

drop policy if exists chat_messages_select on chat_messages;
create policy chat_messages_select on chat_messages
  for select to anon, authenticated using (true);

drop policy if exists chat_messages_insert on chat_messages;
create policy chat_messages_insert on chat_messages
  for insert to anon, authenticated with check (true);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'chat_messages'
     ) then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
end $$;

notify pgrst, 'reload schema';`;

const Chat = {
  room: 'global',
  messages: [],
  messageMap: new Map(),
  lastId: 0,
  unsub: null,
  pollTimer: null,
  loadSeq: 0,
  status: 'idle',
  missingTable: false,
  useDemoFallback: false,
  demoDb: null,
  guestName: store.get('eea_chat_guest_name', ''),
  sentIds: new Set(),
  unreadCount: 0,
  visHandler: null
};

function activeChatDb() {
  if (Chat.useDemoFallback && Chat.demoDb) {
    return Chat.demoDb;
  }
  return App.db;
}

function getRoomLabel(roomId) {
  const found = CHAT_ROOMS.find(r => r.id === roomId);
  return found ? found.label : roomId;
}

function isMissingChatTableError(err) {
  if (!err) return false;
  if (err.code === 'PGRST205' || err.code === '42P01') return true;
  const msg = String(err.message || '');
  return /chat_messages/i.test(msg) && /schema cache|does not exist|not find the table/i.test(msg);
}

function cleanupLiveListeners() {
  if (Chat.unsub) {
    try {
      Chat.unsub();
    } catch { }
    Chat.unsub = null;
  }
  if (Chat.pollTimer) {
    clearInterval(Chat.pollTimer);
    Chat.pollTimer = null;
  }
}

function stopChat() {
  cleanupLiveListeners();
  if (Chat.visHandler) {
    document.removeEventListener('visibilitychange', Chat.visHandler);
    Chat.visHandler = null;
  }
  Chat.loadSeq += 1;
}

function setChatStatus(kind, label) {
  Chat.status = kind;
  const chip = $('#chatStatus');
  if (chip) {
    chip.className = 'chat-status ' + kind;
    const lbl = $('.lbl', chip);
    if (lbl) lbl.textContent = label;
  }
  updateChatSidebarMeta();
}

function updateChatSidebarMeta() {
  const modeEl = $('#chatModeLabel');
  if (modeEl) {
    const db = activeChatDb();
    modeEl.textContent = (!db || db.mode === 'local')
      ? 'โหมดเดโม (LocalStorage)'
      : `Supabase (${db.host})`;
  }
  const roomEl = $('#chatRoomLabel');
  if (roomEl) {
    roomEl.textContent = getRoomLabel(Chat.room);
  }
  const countEl = $('#chatCount');
  if (countEl) {
    countEl.textContent = `${Chat.messages.length} ข้อความ`;
  }
}

function fmtChatTime(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function isOwnMessage(msg) {
  if (!msg) return false;
  if (App.player && msg.player_id !== null && msg.player_id !== undefined) {
    if (Number(msg.player_id) === Number(App.player.player_id)) return true;
  }
  return Chat.sentIds.has(Number(msg.message_id));
}

function renderChatMessage(msg) {
  const mine = isOwnMessage(msg);
  const timeText = fmtChatTime(msg.created_at);
  const usernameTag = msg.sender_username
    ? `<span class="chat-user">@${esc(msg.sender_username)}</span>`
    : '';

  return `
    <div class="chat-msg${mine ? ' mine' : ''}" data-id="${Number(msg.message_id)}">
      <div class="chat-meta">
        <b class="chat-author">${esc(msg.sender_name)}</b>
        ${usernameTag}
        <span class="chat-time">${esc(timeText)}</span>
      </div>
      <div class="chat-bubble">${esc(msg.message)}</div>
    </div>`;
}

function renderChatMessages(preserveEmpty = true) {
  const feed = $('#chatMessages');
  if (!feed) return;

  if (!Chat.messages.length) {
    if (preserveEmpty) {
      feed.innerHTML = `
        <div class="chat-empty">
          <b>ยังไม่มีข้อความในห้องนี้</b>
          <div class="small muted">พิมพ์ข้อความแรกเพื่อเริ่มคุยกับเพื่อนๆ ได้เลย</div>
        </div>`;
    }
    return;
  }

  feed.innerHTML = Chat.messages.map(renderChatMessage).join('');
}

function scrollChatToBottom() {
  const feed = $('#chatMessages');
  if (!feed) return;
  feed.scrollTop = feed.scrollHeight;
}

function isFeedNearBottom() {
  const feed = $('#chatMessages');
  if (!feed) return true;
  return feed.scrollHeight - feed.scrollTop - feed.clientHeight < 64;
}

function updateJumpBtn() {
  const btn = $('#chatJumpBtn');
  if (!btn) return;
  if (Chat.unreadCount > 0) {
    btn.hidden = false;
    btn.textContent = Chat.unreadCount > 1
      ? `มีข้อความใหม่ ${Chat.unreadCount} ข้อความ ↓`
      : 'มีข้อความใหม่ ↓';
  } else {
    btn.hidden = true;
  }
}

function upsertMessages(rows, options = {}) {
  const { autoScroll = false, playSound = false } = options;
  const feed = $('#chatMessages');
  const wasNearBottom = feed ? isFeedNearBottom() : true;

  let addedCount = 0;
  let hasForeignNew = false;

  for (const row of rows || []) {
    const id = Number(row && row.message_id);
    if (!id) continue;
    const isNew = !Chat.messageMap.has(id);
    Chat.messageMap.set(id, row);
    if (isNew) {
      addedCount += 1;
      if (!isOwnMessage(row)) {
        hasForeignNew = true;
      }
    }
  }

  Chat.messages = [...Chat.messageMap.values()].sort(
    (a, b) => Number(a.message_id) - Number(b.message_id)
  );

  if (Chat.messages.length > 100) {
    Chat.messages = Chat.messages.slice(-100);
    Chat.messageMap = new Map(Chat.messages.map(m => [Number(m.message_id), m]));
  }

  Chat.lastId = Chat.messages.length
    ? Number(Chat.messages[Chat.messages.length - 1].message_id)
    : 0;

  updateChatSidebarMeta();
  renderChatMessages(true);

  if (autoScroll === true || (autoScroll === 'if-near-bottom' && wasNearBottom)) {
    scrollChatToBottom();
    Chat.unreadCount = 0;
    updateJumpBtn();
  } else if (addedCount > 0 && autoScroll === 'if-near-bottom') {
    Chat.unreadCount += addedCount;
    updateJumpBtn();
  }

  if (playSound && hasForeignNew) {
    Sound.play('click');
  }
}

function refreshChatIdentity() {
  const box = $('#chatIdentity');
  if (!box) return;

  if (App.player) {
    box.innerHTML = `
      <span class="badge">ส่งในชื่อ: ${esc(App.player.display_name)} <span class="muted">@${esc(App.player.username)}</span></span>
      <button type="button" class="btn ghost sm" id="chatPickPlayer">เปลี่ยนผู้เล่น</button>`;
  } else {
    box.innerHTML = `
      <label class="small muted" for="chatGuestName">ชื่อเล่น:</label>
      <input id="chatGuestName" class="chat-guest-input" maxlength="40" placeholder="ใส่ชื่อเล่น (เช่น ผู้กล้า01)" value="${esc(Chat.guestName)}" autocomplete="off">
      <button type="button" class="btn ghost sm" id="chatPickPlayer">เลือกผู้เล่น</button>`;

    const guestInput = $('#chatGuestName', box);
    if (guestInput) {
      guestInput.oninput = () => {
        Chat.guestName = guestInput.value;
        store.set('eea_chat_guest_name', Chat.guestName);
      };
    }
  }

  const pickBtn = $('#chatPickPlayer', box);
  if (pickBtn) {
    pickBtn.onclick = () => openPicker(() => refreshChatIdentity());
  }

  if (Chat.messages.length && $('#chatMessages')) {
    renderChatMessages(true);
  }
}

async function copySetupSql() {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(CHAT_SETUP_SQL);
      toast('คัดลอกคำสั่ง SQL แล้ว นำไปวางใน Supabase SQL Editor ได้เลย', 'ok');
      return;
    }
  } catch { }

  const ta = document.createElement('textarea');
  ta.value = CHAT_SETUP_SQL;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    toast('คัดลอกคำสั่ง SQL แล้ว นำไปวางใน Supabase SQL Editor ได้เลย', 'ok');
  } catch {
    toast('คัดลอกอัตโนมัติไม่สำเร็จ กรุณาเปิดดูโค้ด SQL ด้านล่างแล้วคัดลอกเอง', 'err');
  }
  ta.remove();
}

async function pollRoomUpdates(token, room) {
  if (token !== Chat.loadSeq || App.view !== 'chat' || Chat.missingTable || document.hidden) return;
  const db = activeChatDb();
  if (!db) return;

  try {
    const newRows = await db.chatMessagesSince(room, Chat.lastId, 50);
    if (token !== Chat.loadSeq || App.view !== 'chat') return;
    if (Array.isArray(newRows) && newRows.length) {
      upsertMessages(newRows, { autoScroll: 'if-near-bottom', playSound: true });
    }
  } catch {
    // ซ่อน error ชั่วคราวระหว่างรอบซิงก์อัตโนมัติ
  }
}

async function connectRoom(room) {
  cleanupLiveListeners();

  Chat.room = room;
  const token = ++Chat.loadSeq;

  Chat.messageMap.clear();
  Chat.messages = [];
  Chat.lastId = 0;
  Chat.unreadCount = 0;
  updateJumpBtn();

  $$('#chatRooms button').forEach(btn => {
    btn.classList.toggle('on', btn.dataset.room === room);
  });
  updateChatSidebarMeta();

  const errBox = $('#chatErr');
  if (errBox) {
    errBox.textContent = '';
    errBox.classList.remove('on');
  }

  const setupBox = $('#chatSetup');
  const mainArea = $('#chatMainArea');
  if (setupBox) setupBox.hidden = true;
  if (mainArea) mainArea.hidden = false;

  const feed = $('#chatMessages');
  if (feed) feed.innerHTML = inlineLoading();

  setChatStatus('connecting', 'กำลังเชื่อมต่อ…');

  const db = activeChatDb();

  try {
    const rows = await db.chatMessages(room, 60);
    if (token !== Chat.loadSeq || App.view !== 'chat') return;

    Chat.missingTable = false;
    if (setupBox) setupBox.hidden = true;
    if (mainArea) mainArea.hidden = false;

    upsertMessages(rows, { autoScroll: true, playSound: false });

    const startPolling = intervalMs => {
      if (Chat.pollTimer) clearInterval(Chat.pollTimer);
      Chat.pollTimer = setInterval(() => pollRoomUpdates(token, room), intervalMs);
    };

    if (db.mode === 'local') {
      Chat.unsub = db.subscribeChat(
        room,
        msg => {
          if (token !== Chat.loadSeq || App.view !== 'chat') return;
          upsertMessages([msg], { autoScroll: 'if-near-bottom', playSound: true });
        },
        () => {
          if (token !== Chat.loadSeq || App.view !== 'chat') return;
          setChatStatus('local', 'โหมดเดโม (Local)');
        }
      );
      return;
    }

    // เริ่มซิงก์สำรองระหว่างรอ Realtime และสลับจังหวะเมื่อ Realtime เชื่อมต่อสำเร็จ
    setChatStatus('polling', 'Live · ซิงก์อัตโนมัติ');
    startPolling(3000);

    Chat.unsub = db.subscribeChat(
      room,
      msg => {
        if (token !== Chat.loadSeq || App.view !== 'chat') return;
        upsertMessages([msg], { autoScroll: 'if-near-bottom', playSound: true });
      },
      status => {
        if (token !== Chat.loadSeq || App.view !== 'chat') return;
        if (status === 'SUBSCRIBED') {
          setChatStatus('realtime', 'Live · Realtime');
          startPolling(15000);
        } else if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED' ||
          status === 'UNAVAILABLE'
        ) {
          setChatStatus('polling', 'Live · ซิงก์อัตโนมัติ');
          startPolling(3000);
        }
      }
    );
  } catch (err) {
    if (token !== Chat.loadSeq || App.view !== 'chat') return;

    if (db.mode === 'supabase' && isMissingChatTableError(err)) {
      Chat.missingTable = true;
      setChatStatus('setup', 'รอสร้างตาราง');
      if (setupBox) setupBox.hidden = false;
      if (mainArea) mainArea.hidden = true;
      return;
    }

    setChatStatus('err', 'เชื่อมต่อไม่สำเร็จ');
    if (feed) {
      feed.innerHTML = `
        <div class="notice warn" style="margin:auto">
          <div>
            <b>โหลดข้อความไม่สำเร็จ:</b> ${esc(err.message)}
            <div style="margin-top:10px">
              <button type="button" class="btn sm blue" id="chatRetryFeed">ลองใหม่</button>
            </div>
          </div>
        </div>`;
      const retryBtn = $('#chatRetryFeed', feed);
      if (retryBtn) retryBtn.onclick = () => connectRoom(room);
    }
  }
}

async function handleChatSend(e) {
  e.preventDefault();
  const errBox = $('#chatErr');
  const sendBtn = $('#chatSendBtn');
  const input = $('#chatInput');
  const countEl = $('#chatCharCount');

  if (errBox) {
    errBox.textContent = '';
    errBox.classList.remove('on');
  }

  const showErr = msg => {
    if (errBox) {
      errBox.textContent = msg;
      errBox.classList.add('on');
    }
  };

  let senderName = '';
  let senderUsername = null;
  let playerId = null;

  if (App.player) {
    senderName = String(App.player.display_name || '').trim();
    senderUsername = App.player.username || null;
    playerId = App.player.player_id;
  } else {
    const guestInput = $('#chatGuestName');
    senderName = String((guestInput ? guestInput.value : Chat.guestName) || '').trim();
    if (!senderName) {
      showErr('กรุณาใส่ชื่อเล่น หรือกดปุ่ม "เลือกผู้เล่น" ก่อนส่งข้อความ');
      if (guestInput) guestInput.focus();
      return;
    }
    if ([...senderName].length > 40) {
      showErr('ชื่อเล่นต้องยาวไม่เกิน 40 ตัวอักษร');
      if (guestInput) guestInput.focus();
      return;
    }
    Chat.guestName = senderName;
    store.set('eea_chat_guest_name', senderName);
  }

  const text = String(input ? input.value : '').trim();
  if (!text) {
    showErr('กรุณาพิมพ์ข้อความก่อนส่ง');
    if (input) input.focus();
    return;
  }
  if ([...text].length > 300) {
    showErr('ข้อความต้องยาวไม่เกิน 300 ตัวอักษร');
    if (input) input.focus();
    return;
  }

  if (sendBtn) sendBtn.disabled = true;

  const db = activeChatDb();
  const effectivePlayerId = (Chat.useDemoFallback && App.db && App.db.mode !== 'local')
    ? null
    : playerId;

  try {
    const saved = await db.sendChatMessage({
      player_id: effectivePlayerId,
      sender_name: senderName,
      sender_username: senderUsername,
      room: Chat.room,
      message: text
    });

    Chat.sentIds.add(Number(saved.message_id));
    if (input) input.value = '';
    if (countEl) countEl.textContent = '0/300';

    upsertMessages([saved], { autoScroll: true, playSound: false });
    Sound.play('click');
    if (input) input.focus();
  } catch (err) {
    if (err && err.code === '23503' && App.player) {
      setPlayer(null);
      refreshChatIdentity();
      showErr('ไม่พบข้อมูลผู้เล่นที่เลือกไว้ (อาจถูกลบแล้ว) กรุณาเลือกผู้เล่นใหม่หรือใส่ชื่อเล่น');
    } else if (db.mode === 'supabase' && isMissingChatTableError(err)) {
      Chat.missingTable = true;
      cleanupLiveListeners();
      setChatStatus('setup', 'รอสร้างตาราง');
      if ($('#chatSetup')) $('#chatSetup').hidden = false;
      if ($('#chatMainArea')) $('#chatMainArea').hidden = true;
    } else {
      showErr(err.message);
    }
  } finally {
    if (sendBtn) sendBtn.disabled = false;
  }
}

async function loadChat() {
  const container = $('#view-chat');
  if (!container) return;

  stopChat();

  const roomButtonsHtml = CHAT_ROOMS.map(room => `
    <button type="button" data-room="${room.id}" class="${room.id === Chat.room ? 'on' : ''}">
      ${esc(room.label)}
    </button>`).join('');

  const demoBannerHtml = Chat.useDemoFallback
    ? `<div class="notice info chat-banner" id="chatDemoBanner">
         <div style="flex:1">
           <b>กำลังใช้งานแชตโหมดเดโมบนเบราว์เซอร์</b> — ข้อความถูกเก็บชั่วคราวในเครื่องนี้ จนกว่าจะสร้างตารางบน Supabase
         </div>
         <button type="button" class="btn sm blue" id="chatRetrySupabase">เชื่อมต่อ Supabase อีกครั้ง</button>
       </div>`
    : '';

  container.innerHTML = `
    <div class="grid g-side">
      <section class="card chat-card">
        <div class="chat-head">
          <div class="row" style="gap:10px">
            <h3 style="margin:0">แชตสด (Live Chat)</h3>
            <span class="chat-status connecting" id="chatStatus">
              <span class="dot"></span>
              <span class="lbl">กำลังเชื่อมต่อ…</span>
            </span>
          </div>
          <div class="seg" id="chatRooms" role="tablist" aria-label="ห้องแชต">${roomButtonsHtml}</div>
        </div>

        ${demoBannerHtml}

        <div class="chat-setup" id="chatSetup" hidden>
          <div class="notice warn">
            <div>
              <b>ยังไม่พบตาราง <code>chat_messages</code> ใน Supabase</b><br>
              เปิด <b>Supabase Dashboard → SQL Editor → New query</b> แล้ววางโค้ดจากไฟล์
              <code>database/07_live_chat.sql</code> จากนั้นกด <b>Run</b>
            </div>
          </div>
          <div class="row" style="margin-top:12px">
            <button type="button" class="btn green sm" id="chatCopySql">คัดลอกคำสั่ง SQL</button>
            <button type="button" class="btn blue sm" id="chatRetrySetup">ลองเชื่อมต่อ Supabase อีกครั้ง</button>
            <button type="button" class="btn ghost sm" id="chatUseDemo">ทดลองแชตโหมดเดโมในเครื่อง</button>
          </div>
          <details class="chat-sql-details">
            <summary>ดูคำสั่ง SQL (database/07_live_chat.sql)</summary>
            <pre class="chat-sql mono" id="chatSqlCode"></pre>
          </details>
        </div>

        <div id="chatMainArea">
          <div class="chat-feed-wrap">
            <div class="chat-feed" id="chatMessages" aria-live="polite" role="log">${inlineLoading()}</div>
            <button type="button" class="btn sm blue chat-jump" id="chatJumpBtn" hidden>มีข้อความใหม่ ↓</button>
          </div>

          <form id="chatForm" class="chat-form" autocomplete="off">
            <div class="chat-identity" id="chatIdentity"></div>
            <div class="chat-input-row">
              <input id="chatInput" maxlength="300" placeholder="พิมพ์ข้อความคุยกับเพื่อนๆ…" autocomplete="off">
              <span class="chat-char muted small" id="chatCharCount">0/300</span>
              <button type="submit" class="btn green sm" id="chatSendBtn">ส่ง</button>
            </div>
            <div class="err-box" id="chatErr"></div>
          </form>
        </div>
      </section>

      <aside class="card chat-side" style="align-self:start">
        <h3>ข้อมูลการเชื่อมต่อ</h3>
        <dl class="chat-meta-list">
          <div><dt>โหมดฐานข้อมูล</dt><dd id="chatModeLabel">-</dd></div>
          <div><dt>ตาราง</dt><dd class="mono">chat_messages</dd></div>
          <div><dt>ห้องปัจจุบัน</dt><dd id="chatRoomLabel">${esc(getRoomLabel(Chat.room))}</dd></div>
          <div><dt>ข้อความที่โหลด</dt><dd id="chatCount">0 ข้อความ</dd></div>
        </dl>
        <button type="button" class="btn ghost sm" id="chatRefreshBtn" style="width:100%;margin-top:12px">รีเฟรชข้อความ</button>

        <hr class="chat-divider">
        <h3>วิธีใช้งาน</h3>
        <ul class="chat-tips small muted">
          <li>เลือกผู้เล่นจากแท็บ "ผู้เล่น" หรือพิมพ์ชื่อเล่นสั้นๆ เพื่อส่งข้อความได้ทันที</li>
          <li>สลับห้องคุยแยกตาม <b>ห้องรวม</b>, <b>ด่าน 1</b> และ <b>ด่าน 2</b></li>
          <li>ข้อความอัปเดตสดผ่าน Supabase Realtime พร้อมระบบซิงก์สำรองอัตโนมัติ</li>
        </ul>
      </aside>
    </div>`;

  const sqlPre = $('#chatSqlCode', container);
  if (sqlPre) sqlPre.textContent = CHAT_SETUP_SQL;

  refreshChatIdentity();
  updateChatSidebarMeta();

  $$('#chatRooms button', container).forEach(btn => {
    btn.onclick = () => {
      const nextRoom = btn.dataset.room;
      if (nextRoom && nextRoom !== Chat.room) {
        Sound.play('click');
        connectRoom(nextRoom);
      }
    };
  });

  const form = $('#chatForm', container);
  if (form) form.onsubmit = handleChatSend;

  const input = $('#chatInput', container);
  const charCount = $('#chatCharCount', container);
  if (input && charCount) {
    input.oninput = () => {
      charCount.textContent = `${[...input.value].length}/300`;
    };
  }

  const feed = $('#chatMessages', container);
  if (feed) {
    feed.addEventListener('scroll', () => {
      if (isFeedNearBottom() && Chat.unreadCount > 0) {
        Chat.unreadCount = 0;
        updateJumpBtn();
      }
    });
  }

  const jumpBtn = $('#chatJumpBtn', container);
  if (jumpBtn) {
    jumpBtn.onclick = () => {
      scrollChatToBottom();
      Chat.unreadCount = 0;
      updateJumpBtn();
    };
  }

  const copyBtn = $('#chatCopySql', container);
  if (copyBtn) copyBtn.onclick = copySetupSql;

  const retrySetupBtn = $('#chatRetrySetup', container);
  if (retrySetupBtn) {
    retrySetupBtn.onclick = () => {
      Chat.useDemoFallback = false;
      Chat.missingTable = false;
      connectRoom(Chat.room);
    };
  }

  const useDemoBtn = $('#chatUseDemo', container);
  if (useDemoBtn) {
    useDemoBtn.onclick = async () => {
      useDemoBtn.disabled = true;
      try {
        if (!Chat.demoDb) {
          Chat.demoDb = new LocalBackend();
          await Chat.demoDb.init();
        }
        Chat.useDemoFallback = true;
        Chat.missingTable = false;
        loadChat();
      } finally {
        useDemoBtn.disabled = false;
      }
    };
  }

  const retrySupaBtn = $('#chatRetrySupabase', container);
  if (retrySupaBtn) {
    retrySupaBtn.onclick = () => {
      Chat.useDemoFallback = false;
      Chat.missingTable = false;
      loadChat();
    };
  }

  const refreshBtn = $('#chatRefreshBtn', container);
  if (refreshBtn) {
    refreshBtn.onclick = () => {
      Sound.play('click');
      connectRoom(Chat.room);
    };
  }

  Chat.visHandler = () => {
    if (!document.hidden && App.view === 'chat' && !Chat.missingTable) {
      pollRoomUpdates(Chat.loadSeq, Chat.room);
    }
  };
  document.addEventListener('visibilitychange', Chat.visHandler);

  connectRoom(Chat.room);
}
