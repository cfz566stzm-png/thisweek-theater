/* 이번주극장 — 모션·통합 뷰 내비게이션 (영시미 톤: 스프링 감의 짧은 전환, 과하지 않게)
   · 스크롤 등장(.rv), 상단 탭 인디케이터·스크롤 스파이, 헤더 높이 변수(--hdr)
   · prefers-reduced-motion 이면 모두 끈다. */
(function () {
  "use strict";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var root = document.documentElement;

  /* ---------- 헤더 높이 → 앵커 여백(--hdr) ---------- */
  function setHdr() {
    var h = document.getElementById("siteHeader");
    if (h) root.style.setProperty("--hdr", h.offsetHeight + "px");
  }
  setHdr();
  window.addEventListener("resize", setHdr);
  window.addEventListener("load", setHdr);

  /* ---------- 스크롤 등장 ---------- */
  var rv = Array.prototype.slice.call(document.querySelectorAll(".rv"));
  if (rv.length) {
    if (!reduce && "IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            en.target.classList.add("is-in");
            io.unobserve(en.target);
          }
        });
      }, { rootMargin: "0px 0px -6% 0px", threshold: 0.05 });
      rv.forEach(function (el) { io.observe(el); });
    } else {
      rv.forEach(function (el) { el.classList.add("is-in"); });
    }
  }

  /* ---------- 헤더: 스크롤하면 살짝 그림자 + 아래로 내리면 숨고 올리면 나타난다 ---------- */
  var hdr = document.getElementById("siteHeader");
  var holdHeaderUntil = 0;   /* 탭·해시로 이동하는 동안은 숨기지 않는다 */
  if (hdr) {
    var lastY = window.scrollY, acc = 0, ticking = false;
    var showHeader = function () { hdr.classList.remove("is-hidden"); };
    var hideHeader = function () { hdr.classList.add("is-hidden"); };
    var applyHeader = function () {
      ticking = false;
      var y = window.scrollY;
      hdr.classList.toggle("is-scrolled", y > 6);
      var dy = y - lastY;
      if (y <= 4) { acc = 0; showHeader(); lastY = y; return; }        /* 맨 위에서는 항상 보인다 */
      if (Date.now() < holdHeaderUntil) { acc = 0; showHeader(); lastY = y; return; }
      if ((dy > 0 && acc < 0) || (dy < 0 && acc > 0)) acc = 0;         /* 방향이 바뀌면 누적 초기화 */
      acc += dy;
      /* 아래로 26px 넘게 내리면 숨기고, 위로 8px만 올려도 다시 보인다 */
      if (dy > 0 && acc > 26) hideHeader();
      else if (dy < 0 && acc < -8) showHeader();
      lastY = y;
    };
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(applyHeader);
    }, { passive: true });
    hdr.addEventListener("focusin", showHeader);
    applyHeader();
  }
  function holdHeader(ms) {
    holdHeaderUntil = Date.now() + (ms || 1000);
    if (hdr) hdr.classList.remove("is-hidden");
  }

  /* ---------- 통합 뷰: 탭 인디케이터 + 스크롤 스파이 ---------- */
  if (!document.body.hasAttribute("data-hub")) return;
  var nav = document.getElementById("siteNav");
  var ink = nav ? nav.querySelector(".nav-ink") : null;
  var links = nav ? Array.prototype.slice.call(nav.querySelectorAll(".nav-link")) : [];
  var secs = Array.prototype.slice.call(document.querySelectorAll(".hub-sec[data-sec]"));
  if (!nav || !links.length || !secs.length) return;

  var current = "__init";
  function moveInk(link) {
    if (!ink || !link) return;
    var nr = nav.getBoundingClientRect();
    var lr = link.getBoundingClientRect();
    ink.hidden = false;
    ink.style.width = Math.round(lr.width) + "px";
    ink.style.height = Math.round(lr.height) + "px";
    ink.style.transform = "translate(" + Math.round(lr.left - nr.left + nav.scrollLeft) + "px," + Math.round(lr.top - nr.top) + "px)";
  }
  function setActive(key) {
    if (current === key) return;
    current = key;
    links.forEach(function (a) {
      var on = key && a.getAttribute("data-nav") === key;
      if (on) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    if (ink) ink.hidden = !key;
    var link = key ? links.filter(function (a) { return a.getAttribute("data-nav") === key; })[0] : null;
    if (link) {
      moveInk(link);
      /* 좁은 화면에서 선택된 탭이 잘리지 않게 — 필요한 만큼만 민다 */
      var lr = link.getBoundingClientRect(), nr = nav.getBoundingClientRect();
      if (lr.left < nr.left) nav.scrollLeft += (lr.left - nr.left) - 8;
      else if (lr.right > nr.right) nav.scrollLeft += (lr.right - nr.right) + 8;
    }
  }
  var hdrH = function () { return (parseInt(root.style.getPropertyValue("--hdr"), 10) || 60) + 24; };
  var tick = false;
  function spy() {
    tick = false;
    var top = hdrH();
    var found = null;   /* 히어로에서는 어느 탭도 ‘현재 위치’가 아니다 */
    for (var i = 0; i < secs.length; i++) {
      var r = secs[i].getBoundingClientRect();
      if (r.top - top <= 2) found = secs[i].getAttribute("data-sec");
    }
    /* 마지막 영역이 화면을 다 채우지 못하는 경우(짧은 화면) 맨 끝이면 마지막 영역으로 */
    if (found && (window.innerHeight + window.scrollY) >= document.body.scrollHeight - 4) {
      found = secs[secs.length - 1].getAttribute("data-sec");
    }
    setActive(found);
  }
  window.addEventListener("scroll", function () {
    if (tick) return;
    tick = true;
    window.requestAnimationFrame(spy);
  }, { passive: true });
  window.addEventListener("resize", function () { if (current) setActive(current); });
  spy();

  /* 탭을 누르면 그 영역으로 부드럽게 (해시는 남겨 새로고침·공유에도 유지) */
  links.forEach(function (a) {
    a.addEventListener("click", function (ev) {
      var key = a.getAttribute("data-nav");
      var target = document.getElementById(key);
      if (!target) return;
      ev.preventDefault();
      holdHeader(1200);
      target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      setActive(key);
      if (history.replaceState) { try { history.replaceState(null, "", "#" + key); } catch (e) {} }
    });
  });

  /* 처음 열 때 해시가 있으면 그 영역으로 */
  if (location.hash && location.hash.length > 1) {
    var t = document.getElementById(location.hash.slice(1));
    if (t) window.setTimeout(function () { holdHeader(1000); t.scrollIntoView({ behavior: "auto", block: "start" }); }, 60);
  }
})();
