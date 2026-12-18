/* 이번주극장 — 첫 방문 질문 시트 (이메일로 자동 연동하기)
   localStorage ibk_onboarding_done 이 없을 때 한 번만 보여 준다.
   · "메일로 자동 연동 시작" → ibk_user_email 저장 + ibk_onboarding_done 저장
     + 위젯 · 다이나믹 아일랜드 모달을 열고 상단에 솔직한 연동 안내 배지를 표시
   · "그냥 둘러볼게요" → 닫고 ibk_onboarding_done 저장 */
(function () {
  "use strict";
  var DONE_KEY = "ibk_onboarding_done";
  var EMAIL_KEY = "ibk_user_email";
  var modal = document.getElementById("onboardingModal");
  if (!modal) return;

  function storageGet(key) {
    try { return localStorage.getItem(key) || ""; } catch (e) { return ""; }
  }
  function storageSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }
  function homeUrl() {
    return modal.getAttribute("data-home") || "index.html";
  }
  function markDone() {
    storageSet(DONE_KEY, "1");
  }
  function close() {
    modal.hidden = true;
    document.body.classList.remove("ob-lock");
  }
  function openWidgetModal() {
    var widgetModal = document.getElementById("calWidgetModal");
    if (widgetModal) {
      var trigger = document.querySelector("[data-cal-widget-open]");
      if (trigger) {
        trigger.click();
        return;
      }
    }
    // 위젯 모달이 없는 페이지(지역·특가·소개 등)에서는 홈으로 이동해 바로 열어 준다.
    try { sessionStorage.setItem("ibk_open_widget", "1"); } catch (e) {}
    window.location.href = homeUrl() + "?open=widget";
  }
  function show() {
    if (modal.hidden === false) return;
    modal.hidden = false;
    document.body.classList.add("ob-lock");
    setTimeout(function () {
      var input = document.getElementById("obEmail");
      if (input && !input.value) input.focus();
    }, 80);
  }

  if (!storageGet(DONE_KEY)) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", show);
    } else {
      setTimeout(show, 40);
    }
  }

  var form = document.getElementById("obForm");
  var input = document.getElementById("obEmail");
  var err = document.getElementById("obError");

  function clearError() {
    if (err) {
      err.hidden = true;
      err.textContent = "";
    }
    if (input) input.removeAttribute("aria-invalid");
  }
  function showError(message) {
    if (err) {
      err.textContent = message;
      err.hidden = false;
    }
    if (input) {
      input.setAttribute("aria-invalid", "true");
      input.focus();
    }
  }

  if (input) input.addEventListener("input", clearError);

  if (form) {
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var email = (input && input.value ? input.value : "").trim();
      var ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
      if (!ok) {
        showError("이메일 주소를 확인해 주세요. 예: example@gmail.com");
        return;
      }
      storageSet(EMAIL_KEY, email);
      markDone();
      close();
      openWidgetModal();
    });
  }

  var skip = document.getElementById("obSkip");
  if (skip) {
    skip.addEventListener("click", function () {
      markDone();
      close();
    });
  }

  modal.addEventListener("click", function (ev) {
    var node = ev.target;
    if (node && node.getAttribute && node.getAttribute("data-ob-close") !== null) {
      markDone();
      close();
    }
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && !modal.hidden) {
      markDone();
      close();
    }
  });
})();
