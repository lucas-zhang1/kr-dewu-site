/* 静态站 API 垫片（线上只读快照 + GitHub 提交单写回）
 *
 * 背景：线上是 GitHub Pages 静态站，没有后端。页面依赖 /api/*，
 * 在静态站上会 404，表现为空白页/“读取失败”。
 *
 * 读：把 /api/* 映射到发布时导出的 data/api/*.json 快照。
 * 写：参数保存走 GitHub 提交单（window.KR_GH），由仓库 Actions 落库后重新发布。
 * 其它写操作返回 READONLY 说明，而不是让页面崩掉。
 * 本机生产台（127.0.0.1 / localhost）不启用，避免覆盖真实接口。
 */
(function () {
  var host = location.hostname;
  if (host === '127.0.0.1' || host === 'localhost' || host === '') return;

  var REPO = 'lucas-zhang1/kr-dewu-site';
  var READONLY = {
    ok: false,
    code: 'READONLY',
    msg: '线上为只读发布快照：实时采集与同款确认请在本机生产台操作；成本参数请用“保存”生成 GitHub 提交单。'
  };

  function slug(path) {
    return 'api_' + path.replace(/^\/+/, '')
      .replace(/\?/g, '_').replace(/&/g, '_').replace(/=/g, '_')
      .replace(/[^A-Za-z0-9_.\-]/g, '_') + '.json';
  }

  function apiPath(url) {
    var u = String(url);
    var m = u.match(/\/api\/(.+)$/);
    if (m) return m[1];
    if (u.indexOf('api/') === 0) return u.slice(4);
    return null;
  }

  function jsonResp(obj) {
    return new Response(JSON.stringify(obj), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  var origFetch = window.fetch ? window.fetch.bind(window) : null;

  function getJson(url) {
    return origFetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function recomputeGate(entries) {
    var user = entries.filter(function (e) { return e.user_param; });
    var missing = [], estimated = [], confirmed = [];
    user.forEach(function (e) {
      var has = e.value !== null && e.value !== undefined && e.value !== '';
      if (!has || e.state === 'missing') { e.state = 'missing'; e.state_label = '缺失'; missing.push(e); }
      else if (e.state === 'estimated') { e.state_label = '暂估'; estimated.push(e); }
      else { e.state = 'confirmed'; e.state_label = '已确认'; confirmed.push(e); }
    });
    var filled = confirmed.length + estimated.length;
    var precision = missing.length ? 'blocked' : (estimated.length ? 'range' : 'exact');
    return {
      ok: precision === 'exact',
      missing: missing.map(function (e) { return { key: e.key, label: e.label, unit: e.unit }; }),
      estimated: estimated.map(function (e) { return { key: e.key, label: e.label, unit: e.unit }; }),
      confirmed: confirmed.map(function (e) { return { key: e.key, label: e.label, unit: e.unit }; }),
      completeness: user.length ? filled / user.length : 0,
      confirmed_ratio: user.length ? confirmed.length / user.length : 0,
      precision: precision
    };
  }

  function paramsMerged() {
    return Promise.all([
      getJson('data/api/api_params.json'),
      getJson('data/params_override.json').catch(function () { return {}; })
    ]).then(function (res) {
      var data = res[0];
      var ovRaw = res[1] || {};
      var ov = (ovRaw && ovRaw.params && typeof ovRaw.params === 'object') ? ovRaw.params : ovRaw;
      (data.entries || []).forEach(function (e) {
        var o = ov[e.key];
        if (!o) return;
        if (Object.prototype.hasOwnProperty.call(o, 'value')) e.value = o.value;
        if (o.state) e.state = o.state;
        if (o.source) e.source = o.source;
        e.updated_at = o.updated_at || ovRaw.updated_at || e.updated_at;
        e.reviewer = o.reviewer || ovRaw.reviewer || e.reviewer;
      });
      data.gate = recomputeGate(data.entries || []);
      data.override_count = Object.keys(ov).length;
      return data;
    }).catch(function () { return READONLY; });
  }

  function bust(u) {
    if (!u || u.indexOf('data/') < 0) return u;
    if (u.indexOf('_v=') >= 0) return u;
    return u + (u.indexOf('?') >= 0 ? '&' : '?') + '_v=' + Date.now();
  }

  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    if (/^data\//.test(url)) { input = bust(url); }
    var p = apiPath(url);
    if (p === null) return origFetch ? origFetch(input, init) : Promise.reject(new Error('no fetch'));
    var method = ((init && init.method) || 'GET').toUpperCase();
    if (method !== 'GET') return Promise.resolve(jsonResp(READONLY));
    if (p.split('?')[0] === 'params') return paramsMerged().then(jsonResp);
    return (origFetch ? origFetch('data/api/' + slug(p)) : Promise.reject(new Error('no fetch')))
      .then(function (r) { return r.ok ? r : jsonResp(READONLY); })
      .catch(function () { return jsonResp(READONLY); });
  };

  /* 写通道：把参数变更生成一条预填好的 GitHub 提交单，用户点 Submit 即落库 */
  window.KR_GH = {
    submitParams: function (key, label, value, state, source) {
      var payload = { params: {} };
      payload.params[key] = {
        value: (state === 'missing' ? null : (value === '' ? null : Number(value))),
        state: state,
        source: source || ''
      };
      var title = '[参数] ' + label + ' = ' + (state === 'missing' ? '清除' : value) + '（来源：' + (source || '未填') + '）';
      var body = '在线上保存「' + label + '」会生成这条提交单，点下方 “Submit new issue” 即写入。\n\n'
        + '规则：缺失值不按 0 参与利润；暂估只能给区间；已确认必须写来源。\n\n'
        + '```json\n' + JSON.stringify(payload, null, 2) + '\n```\n';
      var url = 'https://github.com/' + REPO + '/issues/new?title=' + encodeURIComponent(title)
        + '&body=' + encodeURIComponent(body);
      window.open(url, '_blank');
      return true;
    }
  };

  window.KR_STATIC = true;
})();
