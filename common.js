/* KR-DEWU 公共导航（R30-K5：业务 6 项 + 系统 2 项 + 更多，单一维护源）
 * 用法：<head> 引入 <script src="/common.js"></script>；顶栏放 <span id="krnavlinks"></span>。
 * 做三件事：渲染导航（业务项靠左、系统项靠右）、高亮当前页、在页首插入流程位置条。
 * 安全：节点一律用 DOM API 创建，不把任何服务端数据拼进 innerHTML；href 只来自本文件常量。
 * 容错：页面内预留静态兜底链接（同为 8 项、同名同序）；本文件加载失败时兜底仍可用。
 */
(function () {
  var BIZ = [
    ["/desk.html", "工作台", "今日采购结论与待办"],
    ["/collector.html", "采集台", "KREAM 行情与国内货源采集（数据入口）"],
    ["/kream.html", "KREAM 行情", "看图选品牌与价格时点"],
    ["/buyrec.html", "购买推荐", "六平台同款货源与毛价差推荐"],
    ["/sources.html", "国内货源", "货源台账与采集"],
    ["/verify.html", "待核验", "看图→填字段→认同款"],
    ["/decision.html", "采购结论", "四态判定与决策依据"]
  ];
  var SYS = [
    ["/procurement.html", "采购管理", "采购台账、任务与 ERP 导出"],
    ["/health.html", "设置与数据健康", "参数、环境、适配器"]
  ];
  var NAV = BIZ.concat(SYS);
  // 旧页入口：不干扰主路径，功能不被隐藏
  var LEGACY = [
    ["/review.html", "逐条核验与同款绑定"],
    ["/erp.html", "ERP 导出"]
  ];
  // 流程位置条：按真实业务关系配置，不把无关页面硬塞成线性流程
  var TRAIL = {
    "/desk.html": ["工作台"],
    "/collector.html": ["工作台", "采集台"],
    "/kream.html": ["工作台", "采集台", "KREAM 行情"],
    "/buyrec.html": ["工作台", "KREAM 行情", "购买推荐"],
    "/sources.html": ["工作台", "国内货源"],
    "/verify.html": ["工作台", "国内货源", "待核验"],
    "/decision.html": ["工作台", "采购结论"],
    "/procurement.html": ["工作台", "采购结论", "采购管理"],
    "/health.html": ["工作台", "设置与数据健康"],
    "/review.html": ["工作台", "待核验", "逐条核验与同款绑定"],
    "/erp.html": ["工作台", "采购结论", "ERP 导出"]
  };
  var HREF_OF = {};
  NAV.concat(LEGACY).forEach(function (i) { HREF_OF[i[1]] = i[0]; });

  var V = "?v=20261231k";

  /* 站点可能部署在子目录（GitHub Pages /kr-dewu-site/），链接必须按当前目录前缀拼接，
     否则子目录部署下会打到域名根目录形成 404。 */
  function base() {
    var p = location.pathname, i = p.lastIndexOf("/");
    return i >= 0 ? p.slice(0, i + 1) : "/";
  }
  function link(path) {
    return base() + String(path).replace(/^\/+/, "") + V;
  }

  function currentPath() {
    var here = location.pathname.split("/").pop() || "";
    here = here.replace(/^\.?\//, "");
    if (here === "" || /^(index|)\.html$/.test(here) || here.indexOf(".") < 0) here = "desk.html";
    return "/" + here;
  }

  function renderNav() {
    var el = document.getElementById("krnavlinks");
    if (!el) return;
    var here = currentPath();
    el.textContent = "";
    function add(item) {
      var a = document.createElement("a");
      a.href = link(item[0]);
      a.textContent = item[1];
      a.title = item[2] || "";
      if (here === item[0]) a.setAttribute("aria-current", "page");
      el.appendChild(a);
    }
    BIZ.forEach(add);
    var sp = document.createElement("span");
    sp.className = "navspacer";
    el.appendChild(sp);
    SYS.forEach(add);

    var box = document.createElement("details");
    var sum = document.createElement("summary");
    sum.textContent = "更多";
    box.appendChild(sum);
    LEGACY.forEach(function (item) {
      var a = document.createElement("a");
      a.href = link(item[0]);
      a.textContent = item[1];
      if (here === item[0]) a.setAttribute("aria-current", "page");
      box.appendChild(a);
    });
    el.appendChild(box);
  }

  function renderCrumb() {
    var here = currentPath();
    var trail = TRAIL[here] || ["工作台"];
    if (trail.length < 2) return;  // 一级页不显示位置条，避免与页头标题重复
    var wrap = document.querySelector(".wrap,main");
    if (!wrap) return;
    var bar = document.createElement("div");
    bar.className = "crumb";
    trail.forEach(function (name, i) {
      if (i) {
        var sep = document.createElement("span");
        sep.textContent = "›";
        bar.appendChild(sep);
      }
      if (i === trail.length - 1) {
        var b = document.createElement("b");
        b.textContent = name;
        bar.appendChild(b);
      } else {
        var a = document.createElement("a");
        a.href = link(HREF_OF[name] || "/desk.html");
        a.textContent = name;
        bar.appendChild(a);
      }
    });
    var head = wrap.querySelector(".top,header");
    if (head && head.nextSibling) wrap.insertBefore(bar, head.nextSibling);
    else if (head) wrap.appendChild(bar);
    else wrap.insertBefore(bar, wrap.firstChild);
  }

  // 只暴露静态导航常量，供页面自测/调试读取；不含任何服务端数据
  window.KR_NAV = NAV;
  window.KR_BIZ = BIZ;
  window.KR_SYS = SYS;
  window.KR_LEGACY = LEGACY;

  function boot() { renderNav(); renderCrumb(); }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
