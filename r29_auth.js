/* KR-DEWU 统一鉴权请求脚本（R29-A3，独立提交、独立验收）
 * 作用：页面里原有的 fetch('/api/...') 不需要逐页改造，统一带上 X-KR-Token。
 * 令牌来源：URL ?token= → sessionStorage('kr_token') → 之后自动带（URL 里的 token 立即清除，不长期暴露在地址栏）。
 * 约束：不改变 strict 鉴权规则、不降低权限、不做匿名降级（无令牌时不带该头，服务端照常 401）。
 */
(function () {
  window.KR_TK = function () {
    try {
      var p = new URLSearchParams(location.search).get("token");
      if (p) {
        sessionStorage.setItem("kr_token", p);
        history.replaceState(null, "", location.pathname + (location.hash || ""));
      }
      return sessionStorage.getItem("kr_token") || "";
    } catch (e) { return ""; }
  };
  // 统一鉴权：页面里原有的 fetch('/api/...') 全部自动带令牌，不再逐页改造
  var _fetch = window.fetch ? window.fetch.bind(window) : null;
  if (_fetch) {
    window.fetch = function (input, init) {
      init = init || {};
      var url = typeof input === "string" ? input : (input && input.url) || "";
      var t = window.KR_TK();
      if (t && /(^|\/)api\//.test(url)) {
        var h = {};
        try {
          if (init.headers) {
            if (typeof Headers !== "undefined" && init.headers instanceof Headers) {
              init.headers.forEach(function (v, k) { h[k] = v; });
            } else { h = Object.assign({}, init.headers); }
          }
        } catch (e) {}
        h["X-KR-Token"] = t;
        init.headers = h;
      }
      return _fetch(input, init);
    };
  }

})();
