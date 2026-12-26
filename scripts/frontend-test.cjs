const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// long: 用最小 DOM 执行实际前端源码，覆盖计算与缺失数据，不依赖额外浏览器或 npm 包。
const elements = new Map();
const element = (id) => {
  if (!elements.has(id)) elements.set(id, {
    textContent: '', innerHTML: '', style: { setProperty() {} }, parentElement: {},
    classList: { toggle() {} }, getContext: () => ({}),
  });
  return elements.get(id);
};
let stream;
let cleared = false;
let pollingInterval;
const context = vm.createContext({
  document: { getElementById: element },
  window: { addEventListener() {}, EventSource: true },
  EventSource: class { constructor() { stream = this; } },
  fetch: () => new Promise(() => {}),
  setInterval: (_callback, interval) => { pollingInterval = interval; return 42; },
  clearInterval: () => { cleared = true; },
});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8'), context);
const run = (code) => vm.runInContext(code, context);
run(`renderMemory({ valid:true, total:8227262464, used:1717448704, available:6509813760,
  percent:20.875, cached:5091618816, buffers:804708352, swapTotal:0 });`);
assert.equal(element('memoryValue').textContent, '21%');
assert.equal(element('memoryUsedSegment').style.width, '20.875%');
assert.equal(element('memoryCacheSegment').style.width, '0%');
run('renderMemory({valid:false})');
assert.equal(element('memoryValue').textContent, '--');
assert.equal(element('memoryUsed').textContent, '--');
assert.equal(run('formatBytes(1024)'), '1.0 KiB');
assert.equal(run('formatRate(null)'), '--');
assert.equal(run('formatPercent(null)'), '--');
assert.equal(run('formatDateTime("bad")'), '--');
assert.equal(run('formatDateTime("")'), '--');
assert.notEqual(run('formatDateTime("2026-09-06T05:24:42Z")'), '--');
run('renderDisk({valid:false,io:{valid:false}})');
assert.equal(element('diskValue').textContent, '--');
assert.equal(element('diskReadRate').textContent, '--');
run(`renderDisk({valid:true,mount:'/',percent:25,total:248215199744,used:57617825792,available:179374231552,
  filesystems:[
    {filesystem:'/dev/mapper/ubuntu--vg-ubuntu--lv',type:'ext4',mount:'/',total:248215199744,used:57617825792,available:179374231552,percent:25},
    {filesystem:'/dev/sda1',type:'ext4',mount:'/mnt/media',total:491106512896,used:209048203264,available:277040467968,percent:44},
    {filesystem:'/dev/sdb2',type:'ext4',mount:'/boot',total:2040373248,used:211017728,available:1705205760,percent:12}
  ],io:{valid:true,rateValid:true,scope:'whole-system-physical',busyPercent:12,readRate:1024,writeRate:2048}})`);
assert.equal(element('diskValue').textContent, '25%');
assert.equal(element('diskVolumeCount').textContent, '2');
assert.ok(element('storageVolumes').innerHTML.includes('/mnt/media'));
assert.ok(!element('storageVolumes').innerHTML.includes('/boot'));
run('renderNetwork({valid:false}, {valid:false})');
assert.equal(element('netErrorsDrops').textContent, '--');
assert.equal(element('tcpEstablished').textContent, '--');
run('renderNetwork({valid:true,rateValid:true,selectedInterfaces:[],scope:"physical",rxRate:1024,txRate:2048,rxBytes:4096,txBytes:8192,rxPacketRate:4,txPacketRate:8,errors:0,drops:0}, {valid:true,established:2,listening:1,udpListening:1,partial:false})');
assert.equal(element('rxRate').textContent, '1.0 KiB/s');
assert.equal(element('trafficTotal').textContent, '12 KiB');
run(`renderCpu({cpu:{valid:false,cores:8,loadValid:false}, temperature:{max:99}})`);
assert.equal(element('cpuValue').textContent, '--');
assert.equal(element('cpuTemp').textContent, '--');
assert.equal(run("typeof renderPortListeners"), 'undefined');
run(`renderProcessTable(els.topCpuTable, [{pid:1,name:'test',cpu:300,cpuValid:true,rss:0}], 'cpu')`);
assert.ok(element('topCpuTable').innerHTML.includes('300.0%'));
run('startFallbackPolling()');
assert.equal(run('state.fallbackTimer'), 42);
assert.equal(pollingInterval, 1000);
// long: SSE 恢复时先清除轮询；这里只验证清理边界，不用伪造完整指标绕过渲染断言。
assert.throws(() => stream.onmessage({data:'invalid-json'}));
assert.ok(cleared);
assert.equal(run('state.fallbackTimer'), null);
console.log('Frontend metrics, multiple storage volumes, network throughput, process hot spots and 1s SSE fallback verified');
