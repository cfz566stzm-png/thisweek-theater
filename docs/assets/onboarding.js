/* 이번주극장 — Google 로그인 게이트 (첫 진입 시트 · 비회원 잠금 · 상태 표시)
   · 최초 방문(ibk_auth_mode 없음)에만 질문 시트를 보여 준다.
     - "Google 이메일로 로그인" → ibk_auth_mode = "member" 저장 + 위젯 · 다이나믹 아일랜드 모달 열기
     - "비회원으로 둘러보기"     → ibk_auth_mode = "guest" 저장 + 시트 닫기
   · 회원(member)이 아니면(비회원 · 미선택) 위젯 · 다이나믹 아일랜드 버튼 라벨에
     "· 로그인 필요"를 붙이고, 버튼을 눌러도 잠금 안내 시트(calLockModal)만 연다.
     실제 차단(모달 미개방 · .ics 내보내기 차단)은 calendar.js 가 함께 막는다.
   · 내 캘린더 · 위젯 모달의 인증 바에서 현재 상태(회원 로그인됨 · 비회원)를 확인하고
     로그아웃 · Google 이메일로 로그인으로 바로 전환할 수 있다.
   · window.IBKAuth 로 상태 확인 · 변경 · 잠금 시트 열기를 다른 스크립트에 제공한다. */
(function () {
  "use strict";
  var MODE_KEY = "ibk_auth_mode";
  var DONE_KEY = "ibk_onboarding_done";
  var MEMBER = "member";
  var GUEST = "guest";
  var WIDGET_LABEL = "위젯 · 다이나믹 아일랜드";
  var WIDGET_LABEL_LOCKED = "위젯 · 다이나믹 아일랜드 · 로그인 필요";
  var LOCK_SVG = '<svg class="auth-lock-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>';

  function storageGet(key) {
    try { return localStorage.getItem(key) || ""; } catch (e) { return ""; }
  }
  function storageSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }
  function getMode() {
    var m = storageGet(MODE_KEY);
    return m === MEMBER || m === GUEST ? m : "";
  }
  function isMember() { return getMode() === MEMBER; }

  function toast(msg) {
    if (typeof window.ibkToast === "function") { window.ibkToast(msg); return; }
    var el = document.getElementById("calToast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    el.classList.add("is-on");
    setTimeout(function () {
      el.classList.remove("is-on");
      setTimeout(function () { el.hidden = true; }, 220);
    }, 3200);
  }

  /* ------------------------------------------------------------------ */
  /* 위젯 모달 · 잠금 안내 시트 DOM                                       */
  /* ------------------------------------------------------------------ */
  var lockModal = document.getElementById("calLockModal");
  var lockLastFocus = null;

  function keepScrollLockIfNeeded() {
    // 일정 추가 모달(calModal)이 아직 열려 있으면 배경 스크롤 잠금은 유지한다.
    var cm = document.getElementById("calModal");
    if (!cm || cm.hidden) document.body.classList.remove("cal-lock");
  }

  function hideDialogs() {
    var w = document.getElementById("calWidgetModal");
    var hid = false;
    if (w && !w.hidden) { w.hidden = true; hid = true; }
    if (lockModal && !lockModal.hidden) { lockModal.hidden = true; hid = true; }
    if (hid) keepScrollLockIfNeeded();
  }

  var lockSource = "";
  function openLockSheet(source) {
    if (!lockModal) return;
    lockSource = source || "";
    lockLastFocus = document.activeElement;
    lockModal.hidden = false;
    document.body.classList.add("cal-lock");
    var sheet = lockModal.querySelector(".cal-sheet");
    if (sheet) sheet.scrollTop = 0;
    var btn = document.getElementById("calLockLogin");
    if (btn) setTimeout(function () { btn.focus({ preventScroll: true }); }, 40);
  }
  function closeLockSheet() {
    if (!lockModal || lockModal.hidden) return;
    lockModal.hidden = true;
    keepScrollLockIfNeeded();
    if (lockLastFocus && lockLastFocus.focus) lockLastFocus.focus();
  }

  /* ------------------------------------------------------------------ */
  /* 상태 반영: 위젯 버튼 라벨 · 인증 바                                  */
  /* ------------------------------------------------------------------ */
  function authBarHtml(member) {
    if (member) {
      return '<span class="auth-chip auth-chip-member"><span class="auth-dot" aria-hidden="true"></span>회원 로그인됨</span>' +
        '<span class="auth-hint">Google 이메일 로그인 · 다이나믹 아일랜드 · 위젯 사용 가능</span>' +
        '<button class="auth-switch" type="button" data-auth-toggle="logout">로그아웃</button>';
    }
    return '<span class="auth-chip auth-chip-guest">' + LOCK_SVG + '비회원</span>' +
      '<span class="auth-hint">다이나믹 아일랜드 · 위젯 · 캘린더 내보내기 잠김</span>' +
      '<button class="auth-switch" type="button" data-auth-toggle="login">Google 이메일로 로그인</button>';
  }

  function applyAuthUI() {
    var member = isMember();

    var btns = document.querySelectorAll("[data-cal-widget-open]");
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      b.classList.toggle("is-locked", !member);
      if (member) {
        b.innerHTML = WIDGET_LABEL;
        b.removeAttribute("aria-disabled");
      } else {
        b.innerHTML = LOCK_SVG + "<span>" + WIDGET_LABEL_LOCKED + "</span>";
        b.setAttribute("aria-disabled", "false");
      }
    }

    var bars = document.querySelectorAll("[data-auth-bar]");
    for (var j = 0; j < bars.length; j++) {
      bars[j].innerHTML = authBarHtml(member);
      bars[j].setAttribute("data-auth-state", member ? "member" : "guest");
    }
  }

  function emit(mode) {
    try {
      document.dispatchEvent(new CustomEvent("ibk:auth", { detail: { mode: mode } }));
    } catch (e) {}
  }

  function setMode(mode) {
    var m = mode === MEMBER ? MEMBER : GUEST;
    storageSet(MODE_KEY, m);
    storageSet(DONE_KEY, "1");
    if (m !== MEMBER) hideDialogs();
    applyAuthUI();
    emit(m);
    return m;
  }

  function openWidgetModalFlow() {
    if (typeof window.ibkOpenWidgetModal === "function") { window.ibkOpenWidgetModal(); return; }
    var trigger = document.querySelector("[data-cal-widget-open]");
    if (trigger) { trigger.click(); return; }
    try { sessionStorage.setItem("ibk_open_widget", "1"); } catch (e) {}
    window.location.href = homeUrl() + "?open=widget";
  }

  window.IBKAuth = {
    MEMBER: MEMBER,
    GUEST: GUEST,
    getMode: getMode,
    isMember: isMember,
    setMode: setMode,
    openLockSheet: openLockSheet,
    closeLockSheet: closeLockSheet,
    refresh: applyAuthUI
  };

  /* ------------------------------------------------------------------ */
  /* 첫 진입 시트                                                        */
  /* ------------------------------------------------------------------ */
  var modal = document.getElementById("onboardingModal");

  function homeUrl() {
    return (modal && modal.getAttribute("data-home")) || "index.html";
  }
  function closeOnboarding() {
    if (!modal) return;
    modal.hidden = true;
    document.body.classList.remove("ob-lock");
  }
  function showOnboarding() {
    if (!modal || modal.hidden === false) return;
    modal.hidden = false;
    document.body.classList.add("ob-lock");
    setTimeout(function () {
      var g = document.getElementById("obGoogle");
      if (g) g.focus();
    }, 80);
  }

  function chooseMember() {
    setMode(MEMBER);
    closeOnboarding();
    toast("Google 이메일로 로그인했어요. 실시간 남은 영화 시간이 표시돼요.");
  }
  function chooseGuest() {
    var wasFirst = getMode() === "";
    setMode(GUEST);
    closeOnboarding();
    if (wasFirst) toast("비회원으로 둘러보는 중이에요. 다이나믹 아일랜드 · 위젯은 잠겨요.");
  }

  if (modal) {
    if (!getMode()) {
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", showOnboarding);
      } else {
        setTimeout(showOnboarding, 40);
      }
    }
    var google = document.getElementById("obGoogle");
    if (google) google.addEventListener("click", chooseMember);
    var skip = document.getElementById("obSkip");
    if (skip) skip.addEventListener("click", chooseGuest);
    var closers = modal.querySelectorAll("[data-ob-close]");
    for (var ci = 0; ci < closers.length; ci++) {
      closers[ci].addEventListener("click", chooseGuest);
    }
  }

  /* ------------------------------------------------------------------ */
  /* 잠금 안내 시트 · 인증 바 클릭 (문서 위임)                             */
  /* ------------------------------------------------------------------ */
  document.addEventListener("click", function (ev) {
    var node = ev.target;
    while (node && node !== document) {
      if (node.getAttribute) {
        if (node.getAttribute("data-cal-lclose") !== null) {
          ev.preventDefault();
          lockSource = "";
          closeLockSheet();
          return;
        }
        if (node.id === "calLockLogin") {
          ev.preventDefault();
          var from = lockSource;
          lockSource = "";
          setMode(MEMBER);
          closeLockSheet();
          if (from === "widget") {
            // 위젯 버튼에서 잠금 시트가 열린 경우: 일정 추가 모달은 닫고 위젯 모달로 이어 간다.
            var cm = document.getElementById("calModal");
            if (cm && !cm.hidden) { cm.hidden = true; document.body.classList.remove("cal-lock"); }
            toast("Google 이메일로 로그인했어요. 다이나믹 아일랜드 · 위젯 잠금이 풀렸어요.");
            openWidgetModalFlow();
          } else {
            toast("Google 이메일로 로그인했어요. 잠금이 풀렸어요.");
          }
          return;
        }
        if (node.getAttribute("data-auth-toggle") !== null) {
          ev.preventDefault();
          var act = node.getAttribute("data-auth-toggle");
          if (act === "login") {
            setMode(MEMBER);
            toast("Google 이메일로 로그인했어요. 다이나믹 아일랜드 · 위젯 잠금이 풀렸어요.");
          } else {
            setMode(GUEST);
            toast("로그아웃했어요. 비회원으로 둘러보는 중이라 다이나믹 아일랜드 · 위젯은 잠겨요.");
          }
          return;
        }
      }
      node = node.parentNode;
    }
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Escape") return;
    if (lockModal && !lockModal.hidden) { closeLockSheet(); return; }
    if (modal && !modal.hidden) { chooseGuest(); return; }
  });

  applyAuthUI();
})();
