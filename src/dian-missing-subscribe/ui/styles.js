export const CSS = `
.ms-page {
  box-sizing: border-box;
  height: 100%;
  min-height: 100%;
  min-width: 0;
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  color-scheme: dark;
  /* 语义色：默认一套深色，跟随宿主浅色时由 .ms-light 覆盖 */
  --ms-bg: #0c0f17;
  --ms-line: rgba(255, 255, 255, 0.120);
  --ms-line-soft: rgba(255, 255, 255, 0.070);
  --ms-line-strong: rgba(255, 255, 255, 0.180);
  --ms-surface: rgba(255, 255, 255, 0.050);
  --ms-surface-2: rgba(255, 255, 255, 0.090);
  --ms-hover: rgba(255, 255, 255, 0.150);
  --ms-text: #e9edf7;
  --ms-text-2: #93a0bd;
  --ms-modal-bg: rgb(11, 13, 20);
  --ms-modal-shadow: 0 24px 60px -24px #000;
  --ms-glow: rgba(124, 157, 255, 0.160);
  --ms-acc: rgb(163, 186, 255);
  color: var(--ms-text);
  background:
    radial-gradient(1200px 600px at 80% -10%, var(--ms-glow), transparent 70%),
    var(--ms-bg);
  font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
  -webkit-text-size-adjust: 100%;
}
.ms-page * { box-sizing: border-box; }
@supports (height: 100dvh) {
  .ms-page { height: 100dvh }
}

/* 跟随宿主浅色主题 */
.ms-page.ms-light {
  color-scheme: light;
  --ms-bg: #f4f6fb;
  --ms-line: rgba(16, 24, 45, 0.120);
  --ms-line-soft: rgba(16, 24, 45, 0.065);
  --ms-line-strong: rgba(16, 24, 45, 0.180);
  --ms-surface: rgba(255, 255, 255, 0.740);
  --ms-surface-2: rgba(16, 24, 45, 0.055);
  --ms-hover: rgba(16, 24, 45, 0.100);
  --ms-text: #141b2e;
  --ms-text-2: #5d6785;
  --ms-modal-bg: #ffffff;
  --ms-modal-shadow: 0 24px 60px -28px rgba(16, 24, 45, 0.420);
  --ms-glow: rgba(124, 157, 255, 0.200);
  --ms-acc: #2c4fa6;
}
.ms-page.ms-light .ms-chip { background: rgba(124, 157, 255, 0.140) }
.ms-page.ms-light .ms-rule-entry {
  color: #2b4a99;
  border-color: rgba(90, 124, 220, 0.340);
  background: linear-gradient(180deg, rgba(124, 157, 255, 0.180), rgba(124, 157, 255, 0.070));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.900), 0 2px 10px -6px rgba(90, 124, 220, 0.550);
}
.ms-page.ms-light .ms-rule-entry:hover {
  border-color: rgba(70, 104, 205, 0.640);
  background: linear-gradient(180deg, rgba(124, 157, 255, 0.260), rgba(124, 157, 255, 0.120));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.950), 0 4px 16px -6px rgba(90, 124, 220, 0.700);
}
.ms-page.ms-light .ms-rule-entry-top { color: #1b2f66 }
.ms-page.ms-light .ms-rule-entry-sub { color: rgba(38, 60, 122, 0.860) }
.ms-page.ms-light .ms-tag-ok { color: #167a4c; background: rgba(43, 170, 110, 0.130); border-color: rgba(43, 170, 110, 0.320) }
.ms-page.ms-light .ms-tag-info { color: #2c4fa6; background: rgba(124, 157, 255, 0.140); border-color: rgba(124, 157, 255, 0.340) }
.ms-page.ms-light .ms-tag-warn { color: #8f5a08; background: rgba(240, 169, 79, 0.190); border-color: rgba(240, 169, 79, 0.420) }
.ms-page.ms-light .ms-tag-muted { color: #55607c }
.ms-page.ms-light .ms-tmdb-rating { color: #8f5a08; background: rgba(240, 169, 79, 0.260); border-color: rgba(240, 169, 79, 0.520) }
.ms-page.ms-light .ms-tmdb-rating .ms-tmdb-star { color: #c98a1e }
.ms-page.ms-light .ms-recent-title, .ms-page.ms-light .ms-record-title { color: #1f9d5e }
.ms-page.ms-light a.ms-recent-title:hover, .ms-page.ms-light a.ms-record-title:hover { color: #167a4c; border-color: rgba(43, 170, 110, 0.600) }
.ms-page.ms-light .ms-preset { color: #2c4fa6; background: rgba(124, 157, 255, 0.140); border-color: rgba(124, 157, 255, 0.360) }
.ms-page.ms-light .ms-preset:hover { background: rgba(124, 157, 255, 0.220) }
.ms-page.ms-light .ms-recent-note { color: #2c4fa6 }
.ms-page.ms-light .ms-recent-note::before { background: #3d6bd6; box-shadow: 0 0 6px rgba(61, 107, 214, 0.550) }
.ms-page.ms-light .ms-toggle-state.is-on { color: #12804f; background: rgba(43, 170, 110, 0.120); border-color: rgba(43, 170, 110, 0.340) }
.ms-page.ms-light .ms-btn-danger { color: #b7251f; background: rgba(226, 74, 74, 0.120); border-color: rgba(226, 74, 74, 0.380) }
.ms-page.ms-light .ms-btn-danger:hover { background: rgba(226, 74, 74, 0.180) }
.ms-page.ms-light .ms-modal { background: rgba(16, 24, 45, 0.360) }
.ms-page.ms-light .ms-modal-card { box-shadow: var(--ms-modal-shadow) }
.ms-page.ms-light .ms-switch::after { box-shadow: 0 2px 6px rgba(16, 24, 45, 0.280) }
.ms-page.ms-light .ms-toast { background: rgba(255, 255, 255, 0.880) }
.ms-page.ms-light .ms-poster { background: rgba(16, 24, 45, 0.080) }
.ms-page.ms-light .ms-tab[aria-selected="true"] { box-shadow: 0 8px 20px -14px rgba(40, 70, 160, 0.800) }


/* 顶栏 */
.ms-head {
  display: flex; align-items: flex-start; gap: 12px; flex-wrap: wrap;
  padding: max(14px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 8px max(16px, env(safe-area-inset-left));
}
.ms-head-titles { flex: 1 1 200px; min-width: 0 }
.ms-head h1 { margin: 0; font-size: 19px; line-height: 1.3; letter-spacing: .01em }
.ms-head p { margin: 3px 0 0; font-size: 12.5px; color: var(--ms-text-2); opacity: .85 }
.ms-head-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap }

/* 通用按钮 */
.ms-page input, .ms-page select, .ms-page textarea { scroll-margin-block: 140px }
.ms-page input, .ms-page select, .ms-page textarea, .ms-page button { font: inherit; -webkit-appearance: none; appearance: none }
.ms-page input[type=checkbox] { -webkit-appearance: checkbox; appearance: auto }

.ms-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 36px; padding: 0 14px; font: inherit; font-size: 13px;
  color: var(--ms-text);
  background: var(--ms-surface-2);
  border: 1px solid var(--ms-line-strong);
  border-radius: 999px; cursor: pointer;
  transition: background .18s ease-out, border-color .18s ease-out, transform .22s cubic-bezier(.22, .61, .36, 1);
}
.ms-btn:hover { background: var(--ms-hover) }
.ms-btn:active { transform: scale(.97) }
.ms-btn:disabled { opacity: .5; cursor: default }
.ms-btn:focus-visible { outline: 2px solid var(--app-accent, #7c9dff); outline-offset: 2px }
.ms-btn-primary {
  color: #fff; border-color: transparent;
  background: linear-gradient(140deg, rgb(134, 165, 255), rgb(97, 125, 214));
  box-shadow: 0 6px 18px -8px rgba(124, 157, 255, 0.700);
}
.ms-btn-primary:hover { filter: brightness(1.06) }
.ms-btn-ghost { background: transparent; border-color: transparent; color: var(--ms-text-2) }
.ms-btn-sm { min-height: 30px; padding: 0 11px; font-size: 12.5px }

/* 区块折叠 */
.ms-fold-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 0 }
.ms-fold-head + .ms-fold-body > * { margin-top: 10px }
.ms-fold {
  flex: none; width: 30px; height: 30px; padding: 0; border-radius: 10px; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--ms-surface-2); border: 1px solid var(--ms-line-strong); color: var(--ms-text-2);
  transition: background .18s, color .18s, transform .18s cubic-bezier(.22,.61,.36,1);
  -webkit-tap-highlight-color: transparent;
}
.ms-fold:hover { background: var(--ms-hover); color: var(--ms-text) }
.ms-fold:active { transform: scale(.94) }
.ms-fold-chev {
  width: 0; height: 0; border-left: 5px solid transparent; border-right: 5px solid transparent;
  border-top: 6px solid currentColor; transition: transform .22s cubic-bezier(.22,.61,.36,1);
  margin-top: -2px;
}
.ms-fold.is-collapsed .ms-fold-chev { transform: rotate(-90deg); margin-top: 0 }
/* 分页条 */
.ms-pager { display: flex; align-items: center; justify-content: center; gap: 10px; margin-top: 12px }
.ms-page-btn { min-height: 30px; padding: 0 14px; border-radius: 9px; font-size: 12.5px }
.ms-page-info { min-width: 58px; text-align: center; font-size: 12.5px; color: var(--ms-text-2); font-variant-numeric: tabular-nums }

/* 折叠动画：0fr ↔ 1fr，内容裁切 + 淡入淡出 */
.ms-fold-body {
  display: grid; grid-template-rows: 1fr; opacity: 1; overflow: hidden;
  transition: grid-template-rows .3s cubic-bezier(.22,.61,.36,1), opacity .22s ease;
}
.ms-fold-body > * { min-height: 0; overflow: hidden }
.ms-fold-body.is-collapsed { grid-template-rows: 0fr; opacity: 0 }
.ms-fold-body.is-collapsed > * { margin-top: 0; margin-bottom: 0 }

/* 运行条：跟在自动运行卡后面 */
.ms-auto-card { padding: 12px 14px }
/* 卡内一行并排、整体靠左 */
.ms-auto-row { flex-wrap: wrap; gap: 10px; align-items: center }
.ms-auto-card .ms-toggle-entries {
  margin-left: 0; margin-top: 0; gap: 8px; flex-wrap: wrap; justify-content: flex-start;
}
.ms-auto-card .ms-rule-entry { margin-left: 0; align-items: flex-start; text-align: left }
.ms-auto-row .ms-run-refresh, .ms-auto-row .ms-run-go { min-height: 34px; margin-left: 2px }
.ms-auto-row .ms-toggle-text { flex: 0 1 auto; min-width: 0 }
.ms-auto-row .ms-toggle-entries { margin-left: auto }
.ms-auto-row .ms-run-go { min-width: 100px; padding: 0 18px; font-size: 13.5px }
.ms-run-note {
  margin-left: auto; flex: 0 1 auto; min-width: 0; font-size: 12px; color: var(--ms-text-2); letter-spacing: .2px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.ms-run-refresh {
  min-height: 38px; padding: 0 18px; border-radius: 12px; font-size: 13.5px; font-weight: 600;
  background: var(--ms-surface-2); border-color: var(--ms-line-strong);
}
.ms-run-go {
  min-height: 38px; min-width: 112px; padding: 0 22px; border-radius: 12px;
  font-size: 14px; font-weight: 700; letter-spacing: .4px; color: #fff;
  background: linear-gradient(135deg, rgb(139, 170, 255) 0%, rgb(98, 126, 214) 100%);
  border: 1px solid rgba(160, 184, 255, .45);
  box-shadow: 0 10px 22px -12px rgba(124, 157, 255, .95), inset 0 1px 0 rgba(255, 255, 255, .22);
  transition: transform .18s cubic-bezier(.22,.61,.36,1), box-shadow .18s cubic-bezier(.22,.61,.36,1);
}
.ms-run-go:hover { filter: brightness(1.05); box-shadow: 0 14px 26px -12px rgba(124, 157, 255, 1), inset 0 1px 0 rgba(255,255,255,.26) }
.ms-run-go:active { transform: translateY(1px) }

/* 标签栏 */
.ms-tabs {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px;
  margin: 4px 12px 12px; padding: 4px;
  background: var(--ms-line-soft);
  border: 1px solid var(--ms-line);
  border-radius: 999px;
}
.ms-tab {
  border: 0; margin: 0; padding: 9px 4px; font: inherit; font-size: 13.5px;
  color: var(--ms-text-2); background: transparent; border-radius: 999px;
  cursor: pointer; min-height: 38px;
}
.ms-tab[aria-selected="true"] {
  color: #fff;
  background: linear-gradient(140deg, rgb(140, 169, 255), rgb(97, 125, 215));
  box-shadow: 0 8px 20px -12px #000;
}

/* 正文 */
.ms-body {
  min-height: 0; overflow: auto; overscroll-behavior-y: contain; -webkit-overflow-scrolling: touch; scroll-padding-bottom: 150px;
  display: flex; flex-direction: column; align-items: center;
  padding: 0 max(12px, env(safe-area-inset-right)) calc(22px + env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
}
/* 内容列居中，最大 1160px */
.ms-body > * { width: 100%; max-width: 1160px }
/* 弹窗遮罩必须铺满视口，不受居中列宽度限制 */
.ms-body > .ms-modal { width: auto; max-width: none }
.ms-head { width: 100%; max-width: 1160px; margin: 0 auto }
.ms-tabs { width: 100%; max-width: 1160px; margin-left: auto; margin-right: auto }
.ms-body > * + * { margin-top: 10px }

.ms-card {
  padding: 14px 16px;
  background: var(--ms-surface);
  border: 1px solid var(--ms-line);
  border-radius: 16px;
  -webkit-backdrop-filter: blur(18px) saturate(140%);
  backdrop-filter: blur(18px) saturate(140%);
}
.ms-card-title { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px }
.ms-card-title h2 { margin: 0; font-size: 14.5px; font-weight: 650 }

/* 上次运行 */
.ms-lastrun { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 12.5px; color: var(--ms-text-2) }
.ms-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--app-accent, #7c9dff); box-shadow: 0 0 8px var(--app-accent, #7c9dff) }
.ms-lastrun b { color: var(--ms-text); font-variant-numeric: tabular-nums }
.ms-chip {
  padding: 2px 8px; border-radius: 999px; font-size: 11.5px;
  background: rgba(124, 157, 255, 0.200);
  color: var(--ms-acc);
}

/* 统计窄带 */

/* 开关行 */
.ms-toggle-row { display: flex; align-items: center; gap: 12px }
.ms-toggle-text { flex: 1 1 auto }
.ms-tabs.is-single { display: none }
.ms-toggle-entries { margin-left: auto; display: flex; align-items: stretch; gap: 8px; flex: none }
.ms-rule-entry {
  margin-left: auto; flex: none; display: flex; flex-direction: column; gap: 2px; align-items: flex-end;
  padding: 8px 14px; border-radius: 11px; cursor: pointer; font: inherit; text-align: right;
  color: rgb(214, 225, 255);
  border: 1px solid rgba(124, 157, 255, 0.480);
  background: linear-gradient(180deg, rgba(124, 157, 255, 0.220), rgba(124, 157, 255, 0.090));
  box-shadow: inset 0 1px 0 var(--ms-line), 0 2px 10px -6px rgba(124, 157, 255, 0.90);
  transition: border-color .15s ease-out, background .15s ease-out, box-shadow .18s ease-out, transform .22s cubic-bezier(.22, .61, .36, 1);
}
.ms-rule-entry:hover {
  border-color: rgba(160, 186, 255, 0.800);
  background: linear-gradient(180deg, rgba(124, 157, 255, 0.320), rgba(124, 157, 255, 0.150));
  box-shadow: inset 0 1px 0 var(--ms-line-strong), 0 4px 16px -6px rgba(124, 157, 255, 1);
}
.ms-rule-entry:active { transform: translateY(1px) }
.ms-rule-entry-top { font-size: 14px; font-weight: 700; letter-spacing: .3px; color: rgb(228, 236, 255) }
.ms-rule-entry-sub { font-size: 12px; color: rgba(206, 219, 255, 0.850); max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.ms-rules-card { width: min(100%, 620px) }
.ms-records-card { width: min(100%, 760px) }
.ms-settings-card { width: min(100%, 720px) }
.ms-records-card .ms-record { border-bottom: 1px solid var(--ms-line-soft) }
.ms-switch { position: relative; flex: none; width: 48px; height: 27px; border-radius: 999px; border: 0; padding: 0; cursor: pointer;
  background: var(--ms-line-strong); transition: background .2s }
.ms-switch[aria-checked="true"] { background: linear-gradient(120deg, #58d68f, #2fb56f); box-shadow: 0 0 0 1px rgba(88, 214, 143, .45), 0 6px 16px -8px rgba(47, 181, 111, .65) }
.ms-switch::after { content: ""; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%;
  background: #fff; box-shadow: 0 2px 6px rgba(0,0,0,.35); transition: transform .2s }
.ms-switch[aria-checked="true"]::after { transform: translateX(20px) }
.ms-toggle-text { display: flex; flex-direction: column; gap: 2px; min-width: 0 }
.ms-toggle-text strong { font-size: 13.5px; font-weight: 650 }
.ms-toggle-text span { font-size: 11.5px; color: var(--ms-text-2) }

/* 表单 */
.ms-form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); gap: 12px }
.ms-field { display: flex; flex-direction: column; gap: 5px; min-width: 0 }
.ms-field label { font-size: 12px; color: var(--ms-text-2) }
.ms-field input, .ms-field select, .ms-field textarea {
  width: 100%; min-height: 36px; padding: 0 11px; font: inherit; font-size: 13px;
  color: var(--ms-text);
  background: var(--ms-surface-2);
  border: 1px solid var(--ms-line-strong);
  border-radius: 10px;
}
.ms-field textarea { padding: 8px 11px; min-height: 64px; resize: vertical }
.ms-field input:focus, .ms-field select:focus, .ms-field textarea:focus { outline: 2px solid rgba(124, 157, 255, 0.600); outline-offset: 0 }
.ms-hint { font-size: 11.5px; color: var(--ms-text-2); opacity: .72 }
.ms-checks { display: flex; flex-wrap: wrap; gap: 8px 18px; margin-top: 10px }
.ms-check { display: inline-flex; align-items: center; gap: 7px; font-size: 12.5px; color: var(--ms-text-2) }
.ms-check input { width: 15px; height: 15px; accent-color: var(--app-accent, #7c9dff) }
.ms-form-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: 12px }
.ms-form-foot .ms-hint { flex: 1 1 180px }

/* 最近记录 / 订阅列表：一行一个，窄屏单列，宽面板自动分列 */
.ms-recent { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 4px 16px; margin-top: 10px }
.ms-btn-compact { width: 24px; min-width: 24px; height: 24px; padding: 0; border-radius: 8px; font-size: 14px; line-height: 1; display: inline-flex; align-items: center; justify-content: center }
.ms-recent-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; min-width: 0 }
.ms-recent-meta .ms-recent-sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.ms-recent-row {
  display: flex; align-items: center; gap: 12px; padding: 8px 6px; border-radius: 12px;
  transition: background .18s;
}
.ms-recent-row:hover { background: var(--ms-surface) }
.ms-recent-row .ms-poster { width: 44px; height: 66px; border-radius: 10px; font-size: 17px }
.ms-recent-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 3px }
.ms-recent-top { display: flex; align-items: center; gap: 8px; min-width: 0 }
.ms-title-line { display: inline-flex; align-items: center; gap: 6px; min-width: 0 }
.ms-title-line .ms-tmdb-rating { flex: none }

/* 评分药丸：琥珀色高亮胶囊 */
.ms-tmdb-rating { display: inline-flex; align-items: center; gap: 2px; padding: 1px 6px; border-radius: 999px; border: 1px solid rgba(240, 169, 79, 0.550); background: rgba(240, 169, 79, 0.240); color: #ffc879; font-size: 11px; font-weight: 700; line-height: 1.5; white-space: nowrap; font-variant-numeric: tabular-nums; box-shadow: 0 2px 8px -4px rgba(240, 169, 79, 0.600) }
.ms-tmdb-rating .ms-tmdb-star { font-size: 10px; line-height: 1; color: #ffc879 }

/* 剧名胶囊本身即 TMDB 链接：去掉默认下划线，悬停提亮描边 */
a.ms-recent-title, a.ms-record-title { text-decoration: none; cursor: pointer }
a.ms-recent-title:hover, a.ms-record-title:hover,
a.ms-recent-title:focus-visible, a.ms-record-title:focus-visible { color: #7ce8ab; border-color: rgba(61, 220, 132, 0.550); background: var(--ms-surface) }

.ms-recent-title, .ms-record-title { display: inline-flex; align-items: center; min-width: 0; padding: 2px 5px; border-radius: 999px; background: var(--ms-surface-2); border: 1px solid var(--ms-line) }
.ms-recent-title { flex: 0 1 auto; font-size: 13px; font-weight: 800; letter-spacing: 0.01em; color: #3ddc84; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.ms-recent-sub { font-size: 11.5px; color: var(--ms-text-2); opacity: .75; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.ms-recent-time { font-size: 11.5px; color: var(--ms-text-2); font-variant-numeric: tabular-nums }

/* 海报块 */
.ms-poster { position: relative; flex: none; overflow: hidden; border-radius: 8px; background: var(--ms-line) }
.ms-poster img { width: 100%; height: 100%; object-fit: cover; display: block }
.ms-poster-fallback {
  display: flex; align-items: center; justify-content: center; font-weight: 600; color: #fff;
  background: linear-gradient(150deg, rgb(148, 175, 255), rgb(80, 103, 176));
}

/* 状态标签 */
.ms-tag {
  flex: none; padding: 2px 8px; border-radius: 999px; font-size: 11.5px; line-height: 1.5;
  border: 1px solid transparent; white-space: nowrap;
}
.ms-tag-ok { color: #5fd39a; background: rgba(79, 209, 142, 0.160); border-color: rgba(79, 209, 142, 0.340) }
.ms-tag-info { color: rgb(153, 179, 255); background: rgba(124, 157, 255, 0.160); border-color: rgba(124, 157, 255, 0.320) }
.ms-tag-warn { color: #f0b45f; background: rgba(240, 169, 79, 0.160); border-color: rgba(240, 169, 79, 0.340) }
.ms-tag-muted { color: var(--ms-text-2); background: var(--ms-surface-2); border-color: var(--ms-hover) }

/* 规则卡片 */
.ms-rule { padding: 12px 14px; border-radius: 14px; background: var(--ms-surface); border: 1px solid var(--ms-line) }
.ms-rule + .ms-rule { margin-top: 8px }
.ms-rule-top { display: flex; align-items: center; gap: 10px }
.ms-rule-name { flex: 1 1 auto; min-width: 0; font-size: 13.5px; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.ms-rule-meta { margin-top: 6px; font-size: 11.5px; color: var(--ms-text-2); opacity: .8; display: flex; flex-wrap: wrap; gap: 6px 12px }
.ms-rule-actions { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px }

/* 记录页 */
.ms-record {
  display: flex; align-items: center; gap: 12px; padding: 10px 8px; border-radius: 12px;
  border-bottom: 1px solid var(--ms-line-soft);
  transition: background .18s;
}
.ms-record:hover { background: var(--ms-surface) }
.ms-record:last-child { border-bottom: 0 }
.ms-record-poster { width: 36px !important; height: 54px !important; border-radius: 8px; font-size: 14px; box-shadow: 0 6px 14px -8px #000 }
.ms-record-time { flex: none; width: 66px; font-size: 11px; color: var(--ms-text-2); opacity: .8; font-variant-numeric: tabular-nums }
.ms-record-main { flex: 1 1 auto; min-width: 0 }
.ms-record-title { font-size: 13px; font-weight: 800; letter-spacing: 0.01em; color: #3ddc84; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.ms-record-sub { font-size: 11.5px; margin-top: 2px; color: var(--ms-text-2); opacity: .75; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }

/* 空状态与提示 */
.ms-empty { padding: 22px 8px; text-align: center; font-size: 12.5px; color: var(--ms-text-2) }
.ms-toast {
  position: sticky; bottom: 8px; margin: 10px auto 0; max-width: 420px;
  padding: 8px 14px; text-align: center; font-size: 12.5px; border-radius: 999px;
  background: var(--ms-line);
  border: 1px solid var(--ms-line-strong);
}
.ms-load { padding: 28px 8px; text-align: center; font-size: 12.5px; color: var(--ms-text-2) }

/* 窄屏与触屏 */
@media (max-width: 560px) {
  .ms-run-note { display: none }
  .ms-run-refresh, .ms-run-go { flex: 0 0 auto; min-width: 0; min-height: 32px; padding: 0 13px }
  .ms-auto-row { gap: 8px }
  .ms-rule-entry-sub { max-width: 90px }
  .ms-toggle-entries { gap: 6px }
  .ms-rule-entry { padding: 5px 9px }
  .ms-head { padding: 12px 12px 6px }
  .ms-head h1 { font-size: 17px }
  .ms-tabs { margin: 4px 8px 10px }
  .ms-body { padding: 0 8px 20px }
  .ms-card { padding: 12px 13px; border-radius: 14px }
  .ms-lastrun { font-size: 11.5px }
}
@media (pointer: coarse) {
  .ms-page input, .ms-page select, .ms-page textarea { font-size: max(16px, 1em) }
  .ms-btn { min-height: 44px }
  .ms-switch { min-height: 26px }
}
/* 横屏 / 小高度：收紧留白，弹窗贴满可用高度 */
@media (orientation: landscape) and (max-height: 520px) {
  .ms-head { padding-top: max(8px, env(safe-area-inset-top)) }
  .ms-body { padding-bottom: calc(12px + env(safe-area-inset-bottom)) }
  .ms-modal {
    padding-top: max(10px, env(safe-area-inset-top));
    padding-bottom: max(10px, env(safe-area-inset-bottom));
  }
  .ms-modal-card { max-height: calc(100dvh - 16px) }
}

@media (prefers-reduced-motion: reduce) {
  .ms-page * { transition: none !important; animation: none !important }
}

@keyframes ms-mask-in { from { opacity: 0 } to { opacity: 1 } }
@keyframes ms-mask-out { from { opacity: 1 } to { opacity: 0 } }
@keyframes ms-card-in { from { opacity: 0; transform: translateY(12px) scale(.96) } to { opacity: 1; transform: translateY(0) scale(1) } }
@keyframes ms-card-out { from { opacity: 1; transform: translateY(0) scale(1) } to { opacity: 0; transform: translateY(8px) scale(.97) } }

.ms-modal {
  position: fixed; inset: 0; z-index: 30; display: flex; align-items: center; justify-content: center;
  padding: max(18px, env(safe-area-inset-top)) max(18px, env(safe-area-inset-right)) max(18px, env(safe-area-inset-bottom)) max(18px, env(safe-area-inset-left));
  background: rgba(6, 9, 16, .62); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px);
  overscroll-behavior: contain;
  animation: ms-mask-in .18s ease-out;
}
.ms-modal-card { animation: ms-card-in .22s cubic-bezier(.22, .61, .36, 1) }
.ms-modal.ms-modal-closing { animation: ms-mask-out .17s ease-in forwards }
.ms-modal.ms-modal-closing .ms-modal-card { animation: ms-card-out .17s ease-in forwards }
.ms-modal-card.ms-confirm-card { width: min(100%, 300px) }
.ms-confirm-card { display: flex; flex-direction: column; gap: 6px; padding: 12px 13px; border-radius: 14px }
.ms-confirm-card .ms-modal-head { margin-bottom: 4px }
.ms-confirm-card .ms-modal-head h2 { font-size: 14px }
.ms-confirm-card .ms-hint { font-size: 11.5px; line-height: 1.5; margin: 0 }
.ms-confirm-card .ms-modal-actions { margin-top: 4px; gap: 6px }
.ms-confirm-card .ms-btn { padding: 5px 10px; font-size: 12px }
.ms-modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px }
.ms-btn-danger { background: rgba(255, 99, 99, 0.18); border-color: rgba(255, 99, 99, 0.45); color: #ffb3b3 }
.ms-btn-danger:hover { background: rgba(255, 99, 99, 0.28) }
.ms-modal-card {
  width: min(100%, 640px); max-height: calc(100% - 20px); overflow: auto; -webkit-overflow-scrolling: touch; scroll-padding-bottom: 140px; padding: 16px;
  border-radius: 16px; border: 1px solid var(--ms-line-strong);
  background: var(--ms-modal-bg);
  box-shadow: 0 24px 60px -24px #000;
}
.ms-modal-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px }
.ms-modal-head h2 { margin: 0; font-size: 15px; font-weight: 600 }
.ms-presets { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 14px }
.ms-presets-label { font-size: 12px; color: var(--ms-text-2) }
.ms-preset {
  font: inherit; font-size: 12px; padding: 5px 11px; border-radius: 999px; cursor: pointer;
  color: rgb(163, 186, 255);
  background: rgba(124, 157, 255, 0.160);
  border: 1px solid rgba(124, 157, 255, 0.400);
}
.ms-preset:hover { background: rgba(124, 157, 255, 0.260) }

/* 单列列表 / 双列卡片 */
.ms-list { grid-template-columns: 1fr; gap: 0; margin-top: 6px }
.ms-list .ms-recent-row { border-bottom: 1px solid var(--ms-line-soft); border-radius: 0; padding: 10px 6px }
.ms-list .ms-recent-row:last-child { border-bottom: 0 }
.ms-grid2 { grid-template-columns: repeat(auto-fill, minmax(min(100%, 262px), 1fr)); gap: 6px 10px }

/* 未播出保持紧凑横排：海报在左、剧名在右 */
.ms-grid2 .ms-recent-row { gap: 10px; padding: 6px 4px }
.ms-grid2 .ms-recent-row .ms-poster { width: 52px; height: 78px; border-radius: 9px }
.ms-cols2 { grid-template-columns: repeat(auto-fill, minmax(min(100%, 262px), 1fr)); gap: 6px 10px; margin-top: 10px }
.ms-cols2 .ms-recent-row {
  align-items: stretch; gap: 8px; min-height: 0; padding: 6px 8px; border: 1px solid var(--ms-line);
  border-radius: 12px; background: var(--ms-surface);
}
.ms-cols2 .ms-recent-row .ms-poster { width: 46px; height: 100%; min-height: 69px; border-radius: 9px }
.ms-cols2 .ms-recent-row .ms-recent-main { gap: 4px }
.ms-cols2 .ms-recent-sub { font-size: 11px }
.ms-recent-note {
  display: inline-flex; align-items: center; gap: 5px;
  font-size: 11px; font-weight: 650; color: rgb(156, 186, 255);
}
.ms-recent-note::before { content: ''; width: 5px; height: 5px; border-radius: 50%; background: rgb(120, 160, 255); box-shadow: 0 0 6px rgba(120, 160, 255, 0.75) }
.ms-cols2 .ms-btn-compact { width: 22px; min-width: 22px; height: 22px; align-self: flex-start }


/* iOS Safari：输入框小于 16px 会自动放大页面 */
@media (max-width: 560px) {
  .ms-field input, .ms-field select, .ms-field textarea { font-size: 16px }
  .ms-form-grid { grid-template-columns: 1fr }
  .ms-presets { gap: 6px }
  /* 手机上固定两列，卡片同步缩小，避免被挤成一列 */
  .ms-cols2, .ms-grid2 { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 8px }
  .ms-cols2 .ms-recent-row, .ms-grid2 .ms-recent-row { padding: 5px 6px; gap: 8px }
  .ms-cols2 .ms-recent-row .ms-poster, .ms-grid2 .ms-recent-row .ms-poster { width: 44px; height: 66px; border-radius: 8px }
  .ms-cols2 .ms-recent-row .ms-recent-main { gap: 3px }
  .ms-recent-title { font-size: 12.5px }
  .ms-tmdb-rating { padding: 1px 6px; font-size: 11px }
  .ms-tag { padding: 1px 6px; font-size: 10.5px }
  .ms-btn-compact { width: 20px; min-width: 20px; height: 20px; margin-left: auto }
  .ms-body { padding: 0 10px 18px }
  .ms-modal { padding: 12px }
  .ms-confirm-card { width: 100% }
}

/* Safari 专有适配：惯性滚动、按钮点击高亮、iOS 满高 */
@supports (-webkit-touch-callout: none) {
  .ms-body { -webkit-overflow-scrolling: touch }
  .ms-btn, .ms-tab, .ms-preset, .ms-switch, .ms-btn-compact {
    -webkit-appearance: none; -webkit-tap-highlight-color: transparent; touch-action: manipulation;
  }
  .ms-card { -webkit-backface-visibility: hidden }
  .ms-tag { line-height: 1.6 }
}

/* 开关状态更明显 */
.ms-toggle-state {
  display: inline-block; margin-left: 8px; padding: 1px 8px; border-radius: 999px;
  font-size: 11px; font-weight: 600; vertical-align: middle;
}
.ms-toggle-state.is-on { color: #3ddc84; background: rgba(88, 214, 143, .14); border: 1px solid rgba(88, 214, 143, .35) }
.ms-toggle-state.is-off { color: var(--ms-text-2); background: var(--ms-surface-2); border: 1px solid var(--ms-line-strong) }

/* 待核对（中断）任务横幅 */
.ms-att-card { border-color: rgba(240, 169, 79, .420); background: rgba(240, 169, 79, .080) }
.ms-att-card .ms-card-title h2 { color: #e8a23a }
.ms-page.ms-light .ms-att-card .ms-card-title h2 { color: #8f5a08 }
.ms-att-list { display: flex; flex-direction: column; gap: 10px; margin-top: 10px }
.ms-att-row { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; background: var(--ms-surface); border: 1px solid var(--ms-line-soft) }
.ms-att-info { flex: 1 1 auto; min-width: 0 }
.ms-att-title { font-size: 13px; font-weight: 600; color: var(--ms-text) }
.ms-att-desc { margin-top: 2px; font-size: 11.5px; color: var(--ms-text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.ms-att-ops { flex: 0 0 auto; display: flex; gap: 6px }
.ms-att-ops .ms-btn { min-height: 30px; padding: 0 12px; font-size: 12px }`