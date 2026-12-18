/* 이번주극장 — 예고편 플레이어 · 앱 설치 · 모바일 예매 (progressive enhancement) */
(function () {
  "use strict";

  var NOCOOKIE = "https://www.youtube-nocookie.com/embed/";

  function embed(id) {
    return (
      NOCOOKIE +
      encodeURIComponent(id) +
      "?rel=0&modestbranding=1&playsinline=1&hl=ko&autoplay=1"
    );
  }

  function iframe(id, title, eager) {
    var f = document.createElement("iframe");
    f.src = embed(id);
    f.title = title || "공식 예고편";
    f.loading = eager ? "eager" : "lazy";
    f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
    f.allowFullscreen = true;
    f.referrerPolicy = "strict-origin-when-cross-origin";
    f.setAttribute("frameborder", "0");
    return f;
  }

  /* ---------- 1. 상세 페이지 안에서 바로 재생 (클릭 시에만 YouTube 로드) ---------- */
  function mountInline() {
    var player = document.querySelector("[data-trailer-player]");
    if (!player) return;
    var poster = player.querySelector(".trailer-poster");
    var frame = player.querySelector("[data-trailer-frame]");
    var id = player.getAttribute("data-trailer");
    if (!poster || !frame || !id) return;
    var title = player.getAttribute("data-trailer-movie") || "예고편";
    poster.addEventListener("click", function () {
      /* 한 번 누르면 바로 재생 — iframe을 즉시(eager) 붙이고, 로딩 중에는 검은 상자 대신 안내를 보여 준다 */
      player.classList.add("is-loading");
      frame.innerHTML = "";
      frame.hidden = false;
      poster.hidden = true;
      var f = iframe(id, title + " 공식 예고편", true);
      f.addEventListener("load", function () { player.classList.remove("is-loading"); });
      frame.appendChild(f);
      player.classList.add("is-playing");
      window.setTimeout(function () { player.classList.remove("is-loading"); }, 4000);
    });
  }

  /* ---------- 2. 카드에서 누르면 모달 재생 ---------- */
  var modal = document.getElementById("trailerModal");
  var modalFrame = document.getElementById("trailerModalFrame");
  var modalMeta = document.getElementById("trailerModalMeta");
  var modalFoot = document.getElementById("trailerModalFoot");
  var lastFocus = null;

  function openModal(btn) {
    if (!modal || !modalFrame) return;
    var id = btn.getAttribute("data-trailer");
    if (!id) return;
    lastFocus = btn;
    var movie = btn.getAttribute("data-trailer-movie") || "";
    var video = btn.getAttribute("data-trailer-video") || "";
    var channel = btn.getAttribute("data-trailer-channel") || "";
    var channelUrl = btn.getAttribute("data-trailer-channel-url") || "";
    if (modalMeta) modalMeta.textContent = channel ? channel + " · " + video : video;
    if (modalFoot) {
      modalFoot.innerHTML = "";
      var who = document.createElement("span");
      who.textContent = "YouTube 공식 채널 · youtube-nocookie.com 재생";
      modalFoot.appendChild(who);
      if (channelUrl) {
        modalFoot.appendChild(document.createTextNode(" "));
        var a = document.createElement("a");
        a.href = channelUrl;
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = channel + " 채널 ↗";
        modalFoot.appendChild(a);
      }
    }
    modalFrame.innerHTML = "";
    modalFrame.classList.add("is-loading");
    var mf = iframe(id, (movie || "영화") + " 공식 예고편");
    mf.addEventListener("load", function () { modalFrame.classList.remove("is-loading"); });
    modalFrame.appendChild(mf);
    window.setTimeout(function () { modalFrame.classList.remove("is-loading"); }, 4000);
    modal.hidden = false;
    document.body.classList.add("cal-lock");
    var closeBtn = modal.querySelector("[data-trailer-close]");
    if (closeBtn) closeBtn.focus();
  }

  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    if (modalFrame) modalFrame.innerHTML = "";
    document.body.classList.remove("cal-lock");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest && ev.target.closest(".trailer-btn");
    if (btn) {
      ev.preventDefault();
      openModal(btn);
      return;
    }
    if (ev.target.closest && ev.target.closest("[data-trailer-close]")) {
      closeModal();
    }
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") closeModal();
  });

  /* ---------- 2-1. 상세: 이전 화면 버튼 ---------- */
  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest && ev.target.closest("[data-back]");
    if (!btn) return;
    ev.preventDefault();
    if (window.history && window.history.length > 1) window.history.back();
    else {
      var brand = document.querySelector(".brand");
      window.location.href = brand ? brand.getAttribute("href") : "./";
    }
  });

  /* ---------- 2-2. 줄거리 더보기·접기 ---------- */
  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest && ev.target.closest("[data-syn-more]");
    if (!btn) return;
    var body = document.getElementById(btn.getAttribute("aria-controls") || "synBody");
    if (!body) return;
    var open = body.classList.toggle("is-clamped") === false;
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.textContent = open ? "줄거리 접기" : "줄거리 더보기";
  });

  /* ---------- 3. 모바일: 공식 모바일 예매 주소로 연결 ---------- */
  var isMobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (window.matchMedia && window.matchMedia("(max-width: 820px)").matches);
  if (isMobile) {
    document.querySelectorAll("a[data-mobile-href]").forEach(function (a) {
      var m = a.getAttribute("data-mobile-href");
      if (m) {
        a.setAttribute("href", m);
        a.classList.add("is-mobile-link");
      }
    });
  }

  /* ---------- 4. 홈 화면에 추가(설치) 안내 ---------- */
  var DISMISS = "ibk_install_dismiss_v1";
  var bar = document.getElementById("installBar");
  var barText = document.getElementById("installBarText");
  var barGo = document.getElementById("installBarGo");
  var barClose = document.getElementById("installBarClose");
  var deferredPrompt = null;

  function dismissed() {
    try {
      var t = parseInt(localStorage.getItem(DISMISS) || "0", 10);
      return t && Date.now() - t < 1000 * 60 * 60 * 24 * 30;
    } catch (e) {
      return false;
    }
  }
  function dismiss() {
    try {
      localStorage.setItem(DISMISS, String(Date.now()));
    } catch (e) {}
    if (bar) bar.hidden = true;
    document.body.classList.remove("has-install-bar");
  }
  function hideBar() {
    if (bar) bar.hidden = true;
    document.body.classList.remove("has-install-bar");
  }
  function standalone() {
    return (
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true
    );
  }
  function showBar(text, withButton) {
    if (!bar || dismissed() || standalone()) return;
    if (barText) barText.textContent = text;
    if (barGo) barGo.hidden = !withButton;
    // 첫 화면(예고편 플레이어 등)을 가리지 않도록 잠깐 뒤에 올라온다
    setTimeout(function () {
      if (dismissed()) return;
      bar.hidden = false;
      document.body.classList.add("has-install-bar");
      // 본문을 오래 가리지 않도록 7초 뒤 · 스크롤하면 스스로 내려간다(다시 뜨지 않게 30일 보관은 아님)
      setTimeout(hideBar, 7000);
      window.addEventListener("scroll", hideBar, { passive: true, once: true });
    }, 2600);
  }

  window.addEventListener("beforeinstallprompt", function (ev) {
    ev.preventDefault();
    deferredPrompt = ev;
    showBar("홈 화면에 추가하면 앱처럼 전체 화면으로 열려요.", true);
  });

  if (barClose) barClose.addEventListener("click", dismiss);
  if (barGo) {
    barGo.addEventListener("click", function () {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function () {
        deferredPrompt = null;
        dismiss();
      });
    });
  }

  window.addEventListener("appinstalled", dismiss);

  // 아이폰 사파리: 자동 설치 프롬프트가 없어 안내 문구로 알려 준다.
  var ua = navigator.userAgent;
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var isSafari = isIOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|Whale|NAVER|DaumApps/.test(ua);
  if (isIOS && !standalone() && !dismissed()) {
    showBar(
      isSafari
        ? "사파리 공유 → ‘홈 화면에 추가’를 누르면 앱처럼 열려요."
        : "브라우저 메뉴의 ‘홈 화면에 추가’로 앱처럼 열 수 있어요.",
      false
    );
  }

  /* ---------- 5. 오프라인 캐시(서비스 워커) ---------- */
  try {
    var manifestLink = document.querySelector('link[rel="manifest"]');
    var secure = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
    if ("serviceWorker" in navigator && secure && manifestLink) {
      var href = manifestLink.getAttribute("href") || "manifest.webmanifest";
      var swUrl = href.replace(/manifest\.webmanifest.*$/, "sw.js");
      window.addEventListener("load", function () {
        navigator.serviceWorker.register(swUrl).catch(function () {});
      });
    }
  } catch (e) {}

  /* ---------- 6. 영화 목록: 상영 포맷 필터 ---------- */
  var movieFilterRoot = document.querySelector('[data-format-filter="movies"]');
  if (movieFilterRoot) {
    var movieChips = Array.prototype.slice.call(movieFilterRoot.querySelectorAll(".fchip"));
    var movieCount = document.getElementById("movieFormatCount");
    var movieSections = Array.prototype.slice.call(document.querySelectorAll('.section.wrap[id^="tag-"]'));
    var applyMovieFormat = function (fmt) {
      var shown = 0;
      movieSections.forEach(function (sec) {
        var visible = 0;
        sec.querySelectorAll(".movie-item").forEach(function (item) {
          var fmts = (item.getAttribute("data-formats") || "").split("|");
          var ok = fmt === "ALL" || fmts.indexOf(fmt) >= 0;
          item.hidden = !ok;
          if (ok) visible += 1;
        });
        sec.querySelectorAll(".fill-tile").forEach(function (tile) {
          tile.hidden = fmt !== "ALL";
        });
        sec.hidden = visible === 0;
        shown += visible;
      });
      if (movieCount) movieCount.textContent = (fmt === "ALL" ? "전체 " : fmt + " 지원 ") + shown + "편";
      movieChips.forEach(function (c) {
        var on = c.getAttribute("data-format") === fmt;
        c.classList.toggle("is-on", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
    };
    /* 상세를 보고 돌아와도 고른 포맷이 그대로 남도록 sessionStorage에 기억한다 */
    var MOVIE_FMT_KEY = "ibk_movies_fmt_v1";
    movieChips.forEach(function (c) {
      c.addEventListener("click", function () {
        var fmt = c.getAttribute("data-format") || "ALL";
        applyMovieFormat(fmt);
        try { sessionStorage.setItem(MOVIE_FMT_KEY, fmt); } catch (e) {}
      });
    });
    var savedFmt = "ALL";
    try { savedFmt = sessionStorage.getItem(MOVIE_FMT_KEY) || "ALL"; } catch (e) {}
    if (savedFmt !== "ALL") applyMovieFormat(savedFmt);
  }

  mountInline();
})();
