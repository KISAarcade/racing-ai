// E:\KISA_racing\js\studio.js
// Bilibili "AI Infinite Arena" Video Production Studio:
// 1. 6-Team Pre-Race AI Setup Importer (auto-parses LLM JSON replies + dry-run validates stats & drive(obs) code)
// 2. Compact 30Hz->60Hz Interpolated Full-Race Replay Recorder, Instant Fast-Forward Simulator & JSON Save/Load
// 3. Lookahead Predictive AI Broadcast Director (cuts 2.2s ahead of crashes, bomb dodges, fires & lead changes!)
// 4. Native 1920x1080 60FPS Video Exporter (Broadcast HUD without debug buttons OR Pure Clean-Feed 3D Cinema!)

window.KISAStudio = (function () {
  'use strict';

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function lerpAngle(a, b, u) {
    return wrapAngle(a + wrapAngle(b - a) * u);
  }

  function formatClock(sec) {
    const m = Math.floor(Math.max(0, sec) / 60);
    const s = Math.max(0, sec) % 60;
    return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
  }

  // Generate tailored Blind-Test Competition Prompt for any of the 6 AI Web Subscriptions (Referee: Qwen!)
  function buildAiCompetitionPrompt(teamName) {
    return `你好！你现在受邀作为【${teamName}】领队兼首席赛道工程师，参加 B 站硬核赛车电子斗蛐蛐节目《AI 无限竞技场 · 大奖赛》（同场参赛对手：Claude、DeepSeek、GPT、Gemini、Grok、豆包，共 6 支车队 12 台赛车；赛事总裁判长兼主考官：千问；赛制：先经 720m 科目三封闭摸底试车，再战 5 圈总决赛）。

请你根据以下真实物理与盲测赛事规则，为麾下 1号车(主将) 和 2号车(僚机) 分配属性、绑定唯一技能，并独立从零编写自动驾驶与对抗函数 drive(obs)！

【一、核心盲测与物理规则】
1. 全未知盲测赛道（防背板硬性规则）：
   - 正赛赛道总长、弯道分布与路况切换完全保密！途中可能出现高速柏油直道（紧跟前车吃尾流：极速 +7.5%）、急弯路肩、松散砂石(gravel)与湿滑烂泥(mud)，严禁硬编码地图，必须完全依赖车载实时传感器泛化控车！
2. 每车 10 点属性分配（硬性铁律：speed、stability、handling、charge 四项均必须为 0~4 的整数，且四项相加严格等于 10！）：
   - speed (0~4)：极速与加速，每点约 +1.3 m/s 极速；
   - stability (0~4)：抗撞性。每点让车辆耐久的损伤减少 8%、中招后的减速/打转时间缩短 6%、掉速减少 6%，并让后车需要多 1m/s 速度差才能把你顶飞（0点脆皮，4点稳如重坦）；
   - handling (0~4)：抓地力与转向（最大转向角更大、侧向抓地更强，雨地/泥地更不易打滑，紧急变线更快），且每点减少约 4.5% 侧滑磨胎；
   - charge (0~4)：每点缩短 15% 技能冷却（4 点 = 冷却缩短 60%）。
3. 走线流 vs 手刹漂移小喷流（Mini-Turbo）+ 高速追尾顶飞机制：
   - 返回 drift: true 拉手刹甩尾：转向更猛、车尾更容易滑出去，但加速略慢。车身明显侧滑且车速超过约 13.5 m/s 时 obs.driftCharge 会集气（拉着手刹集得更快），侧滑期间技能充能也快 45%；集气 >= 0.56 后松开 drift、让车身回正，就会爆发紫焰「漂移小喷」：+15% 极速、+42% 加速，集气 >= 1.05 时持续 1.35 秒，否则 0.88 秒！
   - 【高速追尾顶飞】：从后方追尾且比前车快很多时，会把前车撞飞上天失控（自己开着⚡氮气或🔥超载时大约快 7m/s 以上就能顶飞，否则要快约 10m/s 以上；前车每点 stability 让门槛再高 1m/s；队友之间不会互相顶飞）。若前车正开着🛡️护盾，则不会被顶飞，反而会把后车震退！
4. 每车唯一锁定技能（5选1，开赛后不可换）：
   - "nitro"（⚡强力氮气，冷却19.5s：2.2s 内 +18%极速、+55%推力，追尾无盾前车极易将其顶飞！注意：轮胎低于 26% 且 stability ≤ 1 时开氮气会过载、扣少量耐久）；
   - "emp"（🌐电磁干扰，冷却12.8s：震荡24m内敌车（开着护盾的不受影响），打断其氮气/小喷并大幅减速2.2s；自身获得3.5s能量汲取 +15%极速）；
   - "missile"（🚀延迟追踪导弹，冷却7.3s：发射前0.35s直线飞行，中段平滑追踪，进入11m末段锁定冻结——被瞄准车辆若在临近撞击前急打方向变线可擦肩躲开！命中后目标打转1.8s、掉速明显，发射者获得2.5s加速并返还50%冷却。提示：贴脸开火会让被击中打转的车挡在你自己面前）；
   - "shield"（🛡️霸体护盾，冷却20.3s：4.5s 内不掉耐久、秒解减速，免疫被后车顶飞、导弹、炸弹、电磁、香蕉皮与路障减速；护盾不会修车）；
   - "banana"（🍌香蕉三连，冷却32s：在车尾连续丢下 3 块香蕉皮，留在赛道12s，踩中打转0.55s并掉速。任何车踩中都会中招——包括自家队友，以及丢出 1.2 秒后的你自己！注意：传感器探测不到香蕉皮）。
5. 车辆耐久 carHealth、轮胎磨损、晴雨剧变与「全队 3 次进站」：
   - 车辆耐久 carHealth 100->0：单次扣耐久（stability 为 0 时）大约为：擦墙最多约 10（撞得越正越狠）、车辆碰撞最多约 6、被顶飞约 9、中导弹约 11、撞炸弹约 13、撞路障桶约 5、踩香蕉皮约 5、电磁约 2；每点 stability 少扣 8%。耐久 70 以上正常；70~35 极速和抓地力逐渐下降；35 以下冒黑烟（obs.smoking=true），氮气/小喷/道具加速效果打七折；降到 0 引擎起火，直升机把车吊回本队维修区强制大修（修满耐久、按天气换新胎；最后一圈则吊在空中修 22 秒、只修耐久不换胎），起火大修不占 3 次进站额度，但实际约损失 30 秒（相当于小半圈，通常会掉 5~7 个名次）。
   - 轮胎寿命 tireHealth 100%->0%（磨平打滑且降速最多30%）；分 "slick"（🔴干地光头胎）与 "wet"（🔵深花纹雨胎）：干柏油路干胎最快，雨胎在干地过热降速 12.5% 且磨损 2.35倍；暴雨积水时干胎抓地暴跌 52% 严重推头水滑，雨胎稳健咬地（泥地/砂石雨胎抓地也强30%+）。
   - 【进站铁律】：整场 5 圈正赛每支车队两台车一共只有 3 次进站（obs.teamPitStopsLeft: 3->0，两车共用），由你的代码返回 boxBox: true 申请：申请的那一帧会同时锁定 pitTire 指定的轮胎（不填则按当时天气自动选），申请后不能撤销，赛车会在下一次经过维修区入口时进站（入口前约 110m 起系统会帮你把方向并到右侧入口，维修区车道内由系统驾驶）；最后一圈（第 5 圈）不能进站。进站把耐久修满、换上新胎：停站时间 = 6 秒换胎 + 每修 10% 耐久加 1 秒（不含穿过维修区车道的时间）。普通进站不能改代码。
   - 【暴雨红旗】：中程会突降暴雨（见下方天气剧本），暴雨开始约 20 秒后裁判长千问打出红旗：全场由系统接管、限速列队驶入维修区（这段时间不会调用你的代码），每台车免费修满耐久、统一换上全新雨胎（这次进站不占 3 次额度）。红旗【不能改代码，也没有任何罚时】：正赛从发车到终点全程只用你的 v3。随后全员回到发车格、按红旗时的名次排好，同一起跑线亮灯重新发车（从「领跑者已跑圈数四舍五入 + 1」那一圈开跑，技能至少充能一半）；红旗时你落后领跑者的距离（每 36 米折算 1 秒）计入总时间，最终按总时间排名（路面先冲线不一定赢，obs.rank / obs.gapToLeader 也按总时间算）。
   - 【天气剧本】：开赛是晴天；大约在领跑者跑到第 2 圈一半时出现约 10 秒降雨预警（weather='rain_warn'），随后暴雨，几秒内路面积水涨满。红旗后雨战继续，临近最后一圈（第 4 圈末）雨停（weather='clearing'），路面约 30 秒内由湿变干，干透后 weather 回到 'sunny'。你必须在代码中精打细算分配 3 次进站：什么时候修车、什么时候换胎。
6. 赛道路障防撞桶、4种补给晶核与💣头名高爆炸弹：
   - 赛道部分路段设有橙白防撞路障桶（见 obs.obstacleAheadDist / obstacleLatOffset）：撞上会把路障撞飞，但无护盾/超载的车会瞬间大幅掉速、约 2.2 秒内极速只剩一半左右，并打断氮气/小喷、扣耐久（路障一段时间后重生）；
   - 补给晶核分波空投：每波 2 批、每批 3 个横排铺满路面（左/中/右），同一波 6 个都是同一种，四种按顺序轮换；每台车每波只能吃 1 个（吃过后本波其余晶核不再出现在 obs.itemAheadDist 里）。四种为："overdrive"（🔥3s +29%极速，无视地形/积水拖慢与路障减速）、"pulse_armor"（🛡️震退 16.5m 内敌车 + 4.5s 护盾）、"charge"（⚡技能瞬间充满 + 短暂冲刺）、"repair"（🔧+40% 胎寿、+30 耐久）；
   - 💣头名炸弹：头名领先第 2 名 10m 以上时，会在它前方约 160m 处的路面投放 1 颗高爆炸弹（同一时间最多 1 颗，约 24 秒后消失，任何车碰到都会引爆；进入 130m 内才会出现在 obs.bombAheadDist / bombLatOffset 里，车身距炸弹 2.65m 内引爆：大幅掉速、打转约 1.5 秒并扣约 13 耐久）！

【二、drive(obs) 车载实时传感器接口（60Hz调用，内置 clamp(v,min,max) 可直接用）】
- 身份与战局：carIndex(0=1号主将 | 1=2号僚机), rank(1~12实时名次，红旗重启后按总时间算), gapToLeader(距第一名秒差), lapsRemaining(剩余整圈数，不含当前圈：第 1 圈时为 4，最后一圈为 0), teamPitStopsLeft(车队剩余总进站次数3~0，两车共用)
- 姿态与前方路况：speed(m/s), lateralOffset(偏离赛道中心线的米数，左负右正), halfWidth(车前约 8m 处的赛道半宽，约7.7~9.5m), headingError(车头朝向与前方 14~34m 处道路方向的夹角，弧度，车速越快看得越远；车头偏右为正、偏左为负), curvature(车前约 8m 处的曲率，单位 1/m 即 1/转弯半径，右弯正左弯负), curvAheadNear(前方18m曲率), curvAheadFar(前方42m曲率), surface(当前路面 'tarmac'|'curb'|'gravel'|'mud'，冲出路面为 'grass'|'mud_deep'), surfaceAhead(前方24m路面), driftCharge(漂移集气 0~1.5)
- 轮胎、天气与维修区：tireHealth(0~100), tireCompound('slick'|'wet'), weather('sunny'|'rain_warn'|'rain'|'clearing'), rainIntensity(降雨强度0~1), trackWetness(路面积水0~1), rainForecastSec(天气倒计时秒数：晴天时为最晚多久进入降雨预警，预警时为距下雨的秒数，下雨时为雨最晚还会下多久，雨停后为999；实际变天常常更早，以 weather 为准), pitEntryDist(沿赛道到维修区入口的米数), carHealth(车辆耐久0~100), smoking(boolean，耐久<35时为true)
- 周边对手与武器威胁（只探测直线距离 42m 内的车）：carAheadDist(其中前方最近一辆车沿赛道的距离，含队友，弯道里可能略超 42m，无则999), carAheadLatDiff(与前车横向间距绝对值，无前车为999), carAheadLatOffset(前车所处横向坐标，左负右正，方便选边超车或吸尾流！), carAheadSpeed(前车速度，无前车为999), isTeammateAhead(前车是否为自家队友boolean！), enemyBehindDist(身后最近敌车沿赛道的距离，无则999), nearbyEnemies(21m 内敌车数量), minEnemyDist(最近敌车的直线距离，无则999), enemyInFrontCone(车头正前方约 ±30°、6~42m 内是否有敌车), incomingMissileDist(55m 内正朝你飞来的敌方导弹距离，无则999), incomingMissileLatDiff(来袭导弹相对本车横向偏移，可用作末段急变线躲导弹！)
- 路障、炸弹与道具：obstacleAheadDist(前方 78m 内最近路障桶距离,无则999), obstacleLatOffset(路障桶横向坐标), bombAheadDist(前方 130m 内炸弹距离,无则999), bombLatOffset(炸弹横向坐标), itemAheadDist(前方 68m 内本波还能吃的补给距离,无则999), itemLatOffset(补给横向坐标), itemType(补给类型，无则 null), skill(本车技能), skillReady(boolean)
- 盲测说明：游戏不提供参考车速和推荐走线，弯道车速、刹车点和切弯走线都要你用曲率传感器（curvature / curvAheadNear / curvAheadFar）自己算。
- 车辆性能参考（干柏油路、新胎、耐久 70 以上）：极速约 48~54 m/s（speed 点数越高越快），转向打满能产生的侧向抓地极限约 35~40 m/s²（handling 点数越高越大），全力刹车减速约 36 m/s²；砂石路抓地约降到 78%、烂泥约 62%，暴雨中的干胎、磨损的轮胎和低耐久也会明显降低抓地。
- 转向极性提示：所有横向坐标均为【左负右正】，steer 负为向左打方向、正为向右打方向（即向目标横向位置 targetLat 靠拢时，转向修正方向与 (targetLat - obs.lateralOffset) 同号、与 -obs.headingError 同号）。
- 转向手感提示：赛车高速时转向很灵敏，如果直接按横向误差大比例打方向，会在直道上左右来回画龙、反复擦墙。建议做法：瞄准前方一段距离（车速越快看得越远）的目标点，按「目标方向角 − headingError」来转向，而不是猛打大比例。
返回值：{ steer: -1~1（必须是有效数字）, throttle: 0~1（不填按 1）, brake: 0~1（不填按 0）, drift: boolean, useSkill: boolean, boxBox: boolean, pitTire: 'slick'|'wet' }
- 代码运行规则：两台车各自运行一份独立的脚本实例；写在 drive 函数外面的变量会一直保留（每台车各一份），可以用来记录状态，红旗重启时会重新初始化。导入时会在晴天/暴雨/雨停/混战/导弹炸弹/最后一圈等 13 种场景下试运行，任何场景报错都无法导入。比赛中 drive 一旦报错或 steer 不是有效数字，该车当帧进入「安全慢行」（60% 速度、不放技能、不进站），报错次数会写进战报公开。
- 科目三与发车顺序：赛前一共跑两次科目三，每次跑完都会把成绩单发给你改代码：v1 跑一测后改 v2，v2 跑二测后改 v3，v3 直接进正赛，正赛全程只用 v3（中途包括红旗都不能再改代码）。v2、v3 两轮各自从你收到成绩单开始计时、到代码成功导入为止（修 bug 的轮次也算），两轮用时相加，总用时越短正赛发车越靠前；1号车占前 6 位，2号车占后 6 位。v1 不计时。

【三、请严格输出以下两部分】
1. 赛前发布会狠话与双车战术解析（150~220字，展现你的鲜明性格，讲清 1号主将 与 2号僚机 如何分工配合、怎么分配 3 次进站修车换胎、如何应对盲测地形与末圈雨停博弈）。
2. 一个标准 JSON 代码块（\`\`\`json ... \`\`\`），注意 script 字符串内请独立编写完整高质量的 function drive(obs) 逻辑，严禁只写空壳：
\`\`\`json
{
  "principalQuote": "进站喊 BOX BOX 时的专属台词",
  "scriptNotes": "20字概括你的算法核心绝活",
  "cars": [
    { "driver": "1号车名", "stats": { "speed": 3, "stability": 2, "handling": 3, "charge": 2 }, "skill": "nitro" },
    { "driver": "2号车名", "stats": { "speed": 2, "stability": 3, "handling": 3, "charge": 2 }, "skill": "shield" }
  ],
  "script": "function drive(obs) {\\n  // 请在此独立编写你的完整自动驾驶、双车协同、躲路障/炸弹/末段躲导弹、修车与晴雨换胎代码！\\n  return { steer: 0, throttle: 1, brake: 0, drift: false, useSkill: false, boxBox: false, pitTire: 'slick' };\\n}"
}
\`\`\``;
  }

  // Extract JSON config from raw AI chat reply (even if wrapped in prose and ```json fences)
  function parseAiReplyText(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) throw new Error('粘贴内容为空');

    // Try fenced ```json ... ``` first, else outer { ... }
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    let candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      candidate = candidate.slice(firstBrace, lastBrace + 1);
    }
    try {
      return JSON.parse(candidate);
    } catch (e) {
      // Fallback: if user pasted pure JS function drive(obs) {...} directly!
      if (trimmed.includes('function drive')) {
        return { script: trimmed };
      }
      throw new Error('未能识别 JSON 数据包，请确认粘贴了包含 ```json ... ``` 的完整回复或 function drive(obs) 代码');
    }
  }

  function createReplayRecorder(track, sim) {
    const PIT_STATES = ['none', 'entering', 'waiting', 'exiting'];
    const SURFACES = ['tarmac', 'curb', 'gravel', 'mud', 'grass', 'mud_deep'];
    const PHASES = ['countdown', 'racing', 'paused_pit', 'finished', 'red_flag', 'red_flag_paused'];
    const RF_STAGES = ['none', 'procession', 'paused', 'releasing', 'done', 'grid'];
    const WEATHERS = ['sunny', 'rain_warn', 'rain', 'clearing'];

    let frames = [];
    let skids = [];
    let timelineEvents = [];
    let radioLog = [];
    let alertLog = [];
    let sfxLog = [];
    let directorOverrides = [];
    let directorSchedule = [];
    let lockedSegments = [];
    let directorVariantSeed = 0;
    let issueMarkers = [];
    let recordedSkidRefSet = new WeakSet();
    let recordedRadioIds = new Set();
    let recordedAlertRef = null;
    let recordedSfxRefSet = new WeakSet();
    let lastRestoredRt = -999;

    let prevLeaderId = null;
    let prevBombCount = 0;
    let prevItemWaveId = 0;
    let prevWeather = 'sunny';
    let prevRfStage = 'none';
    let lastRecordedHlCount = 0;
    let tickCounter = 0;
    let finishedAtRt = null;
    let cutoffPlan = null;
    let carFireFlag = new Array(sim.cars.length).fill(false);
    let carHeliFlag = new Array(sim.cars.length).fill(false);
    let carPitFlag = new Array(sim.cars.length).fill('none');

    function reset() {
      frames = [];
      skids = [];
      timelineEvents = [];
      radioLog = [];
      alertLog = [];
      sfxLog = [];
      directorOverrides = [];
      directorSchedule = [];
      lockedSegments = [];
      directorVariantSeed = 0;
      issueMarkers = [];
      recordedSkidRefSet = new WeakSet();
      recordedRadioIds = new Set();
      recordedAlertRef = null;
      recordedSfxRefSet = new WeakSet();
      lastRestoredRt = -999;
      prevLeaderId = null;
      prevBombCount = 0;
      prevItemWaveId = 0;
      prevWeather = 'sunny';
      prevRfStage = 'none';
      lastRecordedHlCount = 0;
      tickCounter = 0;
      finishedAtRt = null;
      cutoffPlan = null;
      carFireFlag = new Array(sim.cars.length).fill(false);
      carHeliFlag = new Array(sim.cars.length).fill(false);
      carPitFlag = new Array(sim.cars.length).fill('none');
    }

    function addHighlight(t, type, label, carId, color, preferCloseUp) {
      const minGap = (type === 'rain' || type === 'drying') ? 0.5 : (type === 'ram_launch' ? 9.0 : (type === 'pit' || type === 'heli' || type === 'fire' ? 7.5 : 4.0));
      if (timelineEvents.some(ev => ev.type === type && Math.abs(ev.t - t) < minGap)) return;
      timelineEvents.push({ t: Number(t.toFixed(2)), type, label, carId, color, preferCloseUp });
    }

    function captureSfxQueue(drainAfterCapture = false) {
      if (!sim.sfxEvents || sim.sfxEvents.length === 0) return;
      for (const ev of sim.sfxEvents) {
        if (!recordedSfxRefSet.has(ev)) {
          recordedSfxRefSet.add(ev);
          sfxLog.push({
            rt: +ev.t.toFixed(3),
            kind: ev.kind,
            x: ev.x,
            y: ev.y,
            z: ev.z,
            carId: ev.carId
          });
        }
      }
      if (drainAfterCapture) sim.sfxEvents.length = 0;
    }

    function captureStep(drainSfx = false) {
      if (sim.state.racePhase === 'paused_pit' || sim.state.racePhase === 'red_flag_paused') return;

      const t = sim.state.time;
      // the red-flag restart lights keep the race clock running, only the opening start counts down to 0
      const raceTime = sim.state.racePhase === 'countdown' && !sim.state.rfRestart ? -(sim.state.countdown) : t;

      // Hard-cap post-finish recording to 3.5s (Test Track) / 4.0s (Grand Prix) so leaving the page open while editing code NEVER bloats replay!
      let firstFinishFrame = false;
      if (sim.state.racePhase === 'finished') {
        if (finishedAtRt === null) {
          finishedAtRt = raceTime;
          firstFinishFrame = true;
        }
        const postFinishCap = track.isTestTrack ? 3.5 : 4.0;
        if ((raceTime - finishedAtRt) > postFinishCap) {
          if (drainSfx && sim.sfxEvents) sim.sfxEvents.length = 0;
          return;
        }
      } else {
        finishedAtRt = null;
      }

      // Always capture discrete SFX/Explosion events even on odd sub-steps so zero explosions are missed!
      captureSfxQueue(drainSfx);

      tickCounter++;
      // Record every 3rd 60Hz physics step = 20Hz keyframes (plus exact finish-crossing frame!)
      if (tickCounter % 3 !== 1 && !firstFinishFrame) return;

      // Deduplicated Radio Log (stored ONCE per message instead of 13,000 times!)
      for (let i = sim.radioFeed.length - 1; i >= 0; i--) {
        const r = sim.radioFeed[i];
        if (r && !recordedRadioIds.has(r.id)) {
          recordedRadioIds.add(r.id);
          radioLog.push({
            rt: +raceTime.toFixed(2),
            id: r.id,
            color: r.color,
            short: r.short,
            speaker: r.speaker,
            text: r.text,
            tag: r.tag,
            minor: !!r.minor
          });
        }
      }

      // Deduplicated Global Alert Log (stored ONCE per spawn!)
      if (sim.state.globalAlert && sim.state.globalAlert !== recordedAlertRef) {
        recordedAlertRef = sim.state.globalAlert;
        alertLog.push({
          rt: +raceTime.toFixed(2),
          dur: +(sim.state.globalAlert.maxTtl || 3.6).toFixed(2),
          kind: sim.state.globalAlert.kind,
          title: sim.state.globalAlert.title,
          sub: sim.state.globalAlert.sub,
          locators: sim.state.globalAlert.locators
        });
      }

      // Capture newly added skid segments incrementally
      for (let i = Math.max(0, sim.skidSegments.length - 24); i < sim.skidSegments.length; i++) {
        const seg = sim.skidSegments[i];
        if (!recordedSkidRefSet.has(seg)) {
          recordedSkidRefSet.add(seg);
          if (skids.length < 4500) {
            skids.push({
              t: Number(raceTime.toFixed(2)),
              x1: +seg.x1.toFixed(2), y1: +seg.y1.toFixed(2), z1: +seg.z1.toFixed(2),
              x2: +seg.x2.toFixed(2), y2: +seg.y2.toFixed(2), z2: +seg.z2.toFixed(2),
              color: seg.color, alpha: seg.alpha
            });
          }
        }
      }

      // Detect High-Drama Timeline Events for Predictive Auto-Director & Clickable Scrubber Badges!
      if (sim.state.racePhase === 'red_flag' && prevRfStage !== 'procession') {
        const p1r = sim.cars.find(c => c.rank === 1);
        addHighlight(raceTime, 'red_flag', '🚩 暴雨红旗', p1r ? p1r.id : 0, '#EF4444', false);
        prevRfStage = 'procession';
      }
      if (sim.state.racePhase === 'racing') {
        const p1 = sim.cars.find(c => c.rank === 1);
        if (p1 && prevLeaderId !== null && p1.id !== prevLeaderId && t > 6.0) {
          addHighlight(raceTime, 'overtake', `👑 #${p1.num} 登顶P1`, p1.id, p1.team.primary, true);
        }
        if (p1) prevLeaderId = p1.id;

        if (sim.state.weather === 'rain' && prevWeather !== 'rain') {
          addHighlight(raceTime, 'rain', '⛈️ 暴雨降临', p1 ? p1.id : 0, '#38BDF8', false);
        } else if (sim.state.weather === 'clearing' && prevWeather === 'rain') {
          addHighlight(raceTime, 'drying', '🌤️ 末圈雨停放晴', p1 ? p1.id : 0, '#FBBF24', false);
        }
        prevWeather = sim.state.weather;
        const rfStageNow = sim.state.redFlag ? sim.state.redFlag.stage : 'none';
        if (rfStageNow === 'done' && prevRfStage !== 'done') {
          addHighlight(raceTime, 'red_flag_end', '🟢 红旗重启 · 同一起跑线', p1 ? p1.id : 0, '#34D399', false);
        }
        prevRfStage = rfStageNow;

        while (lastRecordedHlCount < sim.highlightEvents.length) {
          const hev = sim.highlightEvents[lastRecordedHlCount++];
          if (hev && hev.type === 'ram_launch') {
            addHighlight(raceTime, 'ram_launch', hev.label || '💥 高速顶飞', hev.carId ?? 0, '#38BDF8', true);
            const lastEv = timelineEvents[timelineEvents.length - 1];
            if (lastEv && hev.victimId != null) lastEv.victimId = hev.victimId;
          }
        }

        if (sim.bombs.length > 0 && prevBombCount === 0) {
          const bm = sim.bombs[0];
          addHighlight(raceTime + 1.4, 'bomb', `💣 头名高爆路障`, bm.targetCarId ?? (p1 ? p1.id : 0), '#EF4444', true);
        }
        prevBombCount = sim.bombs.length;

        const curWave = (sim.trackItems && sim.trackItems[0] && sim.trackItems[0].active) ? sim.trackItems[0].waveId : 0;
        if (curWave > 0 && curWave !== prevItemWaveId) {
          addHighlight(raceTime + 1.6, 'item_drop', `🎁 路口补给刷新`, p1 ? p1.id : 0, '#EC4899', false);
          prevItemWaveId = curWave;
        }

        for (const c of sim.cars) {
          if (c.onFire && !carFireFlag[c.id]) {
            addHighlight(raceTime, 'fire', `🔥 #${c.num} 起火`, c.id, '#F97316', false);
          }
          carFireFlag[c.id] = c.onFire;

          if (c.rescuedByHeli && !carHeliFlag[c.id]) {
            addHighlight(raceTime, 'heli', `🚁 吊装 #${c.num}`, c.id, '#38BDF8', false);
          }
          carHeliFlag[c.id] = c.rescuedByHeli;

          if (c.pitState === 'entering' && carPitFlag[c.id] !== 'entering') {
            addHighlight(raceTime, 'pit', `🔧 #${c.num} 进站`, c.id, '#FBBF24', false);
          }
          carPitFlag[c.id] = c.pitState;
        }
      }

      // Pack 12 cars compactly (including Overdrive & Drift Mini-Turbo states!)
      const carsSnap = sim.cars.map(c => {
        const flags =
          (c.tireCompound === 'wet' ? 1 : 0) |
          (c.inSlipstream ? 2 : 0) |
          (c.smoking ? 4 : 0) |
          (c.onFire ? 8 : 0) |
          (c.rescuedByHeli ? 16 : 0) |
          (c.finished ? 32 : 0);
        const pitIdx = Math.max(0, PIT_STATES.indexOf(c.pitState));
        const surfIdx = Math.max(0, SURFACES.indexOf(c.surface));
        return [
          +c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2),
          +c.heading.toFixed(3), +c.pitch.toFixed(3), +c.roll.toFixed(3),
          +c.steerAngle.toFixed(3), +c.wheelSpin.toFixed(2),
          +c.speed.toFixed(2), +c.tireHealth.toFixed(1), +c.skillCharge.toFixed(2),
          +c.nitroTimer.toFixed(2), +c.shieldTimer.toFixed(2), +c.bananaSpinTimer.toFixed(2), +c.bananaSpinPhase.toFixed(2),
          c.rank, +c.gapToLeader.toFixed(2), c.lap, c.sector, surfIdx,
          pitIdx, +c.pitWaitRemaining.toFixed(2), +c.pitWaitTotal.toFixed(2), c.pitRealMinutesUsed,
          c.team.pitQuotaLeft, c.team.scriptVersion, flags, +(c.brake > 0.15 ? 1 : 0), +c.slipAngle.toFixed(2),
          +(c.overdriveTimer || 0).toFixed(2), +(c.miniTurboTimer || 0).toFixed(2),
          (c.team.pitStopsLeft ?? 3),
          +(c.carHealth ?? 100).toFixed(1),
          c.redFlagHold ? 1 : 0,
          c.redFlagRank || 0,
          +(c.redFlagGap || 0).toFixed(1),
          c.redFlagRelease > 0 ? 1 : 0,
          c.bestLapTime ? +c.bestLapTime.toFixed(2) : 0,
          +(c.lastLapTime || 0).toFixed(2),
          c.finished && c.finishTime != null ? +c.finishTime.toFixed(2) : 0,
          +(c.rfTimeOffset || 0).toFixed(2)
        ];
      });

      const snap = {
        rt: +raceTime.toFixed(3),
        t: +t.toFixed(3),
        p: Math.max(0, PHASES.indexOf(sim.state.racePhase)),
        w: Math.max(0, WEATHERS.indexOf(sim.state.weather)),
        rf: +sim.state.rainForecastSec.toFixed(1),
        cars: carsSnap
      };
      if (sim.state.redFlag) snap.rfs = Math.max(0, RF_STAGES.indexOf(sim.state.redFlag.stage));
      if (sim.state.countdown > 0) snap.cd = +sim.state.countdown.toFixed(2);
      if (sim.state.lightsLit > 0) snap.lit = sim.state.lightsLit;
      if (sim.state.rainIntensity > 0.001) snap.rain = +sim.state.rainIntensity.toFixed(3);
      if (sim.state.trackWetness > 0.001) snap.wet = +sim.state.trackWetness.toFixed(3);
      if (sim.state.pitGateOpen > 0.002) snap.gate = +sim.state.pitGateOpen.toFixed(3);

      if (sim.missiles.length > 0) {
        snap.msl = sim.missiles.map(m => [+m.x.toFixed(2), +m.y.toFixed(2), +m.z.toFixed(2), +m.heading.toFixed(3)]);
      }
      if (sim.bananas.length > 0) {
        snap.bnn = sim.bananas.map(b => [+b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2), +b.ttl.toFixed(1), +(b.rot || 0).toFixed(2)]);
      }
      if (sim.obstacles && sim.obstacles.length > 0) {
        snap.obs = sim.obstacles.map(ob => [
          +ob.x.toFixed(2), +ob.y.toFixed(2), +ob.z.toFixed(2),
          +(ob.pitch || 0).toFixed(2), +(ob.roll || 0).toFixed(2),
          ob.state === 'cooldown' ? 0 : 1, +(ob.popScale ?? 1).toFixed(2)
        ]);
      }
      if (sim.bombs.length > 0) {
        snap.bmb = sim.bombs.map(b => [+b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2), +b.s.toFixed(1), +b.latOffset.toFixed(2)]);
      }
      const activeItm = sim.trackItems.filter(it => it.active);
      if (activeItm.length > 0) {
        snap.itm = activeItm.map(it => [it.id, it.waveId, it.batch, +it.s.toFixed(1), +it.latOffset.toFixed(2), +it.x.toFixed(2), +it.y.toFixed(2), +it.z.toFixed(2), it.type]);
      }
      if (sim.empWaves.length > 0) {
        snap.emp = sim.empWaves.map(w => [+w.x.toFixed(2), +w.y.toFixed(2), +w.z.toFixed(2), +w.radius.toFixed(2), +w.ttl.toFixed(2), w.isBombBlast ? 1 : (w.isPulseArmor ? 2 : 0)]);
      }
      if (sim.helicopters.length > 0) {
        snap.hli = sim.helicopters.map(h => [+h.x.toFixed(2), +h.y.toFixed(2), +h.z.toFixed(2), +h.heading.toFixed(3), +h.rotorAngle.toFixed(2), h.phase, h.car.id]);
      }

      frames.push(snap);
    }

    function computeCutoffPlan() {
      if (track.isTestTrack || !frames.length) return null;
      const heroIdx = sim.cars.findIndex(c => Number(c.num) === 12 && !c.hiddenInTest && !c.isSpectatorCar);
      const activeIdxs = [];
      for (let i = 0; i < sim.cars.length; i++) {
        if (!sim.cars[i].hiddenInTest && !sim.cars[i].isSpectatorCar) activeIdxs.push(i);
      }
      const finSet = new Set();
      let p7FinRt = null;
      let heroFinRt = null;
      for (let fi = 0; fi < frames.length; fi++) {
        const fr = frames[fi];
        const fcList = fr.cars || [];
        for (let k = 0; k < activeIdxs.length; k++) {
          const ci = activeIdxs[k];
          const a = fcList[ci];
          if (!a) continue;
          const fin = (a[39] != null && a[39] > 0) || ((a[26] & 32) !== 0);
          if (fin && !finSet.has(ci)) {
            finSet.add(ci);
            if (p7FinRt == null && finSet.size >= 7) p7FinRt = fr.rt;
            if (ci === heroIdx && heroFinRt == null) heroFinRt = fr.rt;
          }
        }
        if (p7FinRt != null && (heroIdx < 0 || heroFinRt != null)) break;
      }
      if (p7FinRt == null) return null;
      const deadlineRt = p7FinRt + 15.0;
      const maxRawRt = frames[frames.length - 1].rt;
      const heroCaughtWindow = heroFinRt != null && heroFinRt > p7FinRt && heroFinRt <= deadlineRt;
      const stopRt = heroCaughtWindow
        ? Math.min(maxRawRt, heroFinRt + 2.0)
        : Math.min(maxRawRt, deadlineRt + 1.2);
      const hc = heroIdx >= 0 ? sim.cars[heroIdx] : null;
      const hName = hc ? `#${hc.num} ${String(hc.driver || '隼影').replace(/^[A-Za-z0-9._\-\s·・]+/, '').trim() || '隼影'}` : '#12 隼影';
      return { p7FinRt, deadlineRt, heroIdx, heroFinRt, heroCaughtWindow, heroLabel: hName, stopRt };
    }

    function getDurationRange() {
      if (frames.length === 0) return { minRt: -3.6, maxRt: 0, rawMaxRt: 0, count: 0 };
      const rawMax = frames[frames.length - 1].rt;
      return {
        minRt: frames[0].rt,
        maxRt: cutoffPlan ? cutoffPlan.stopRt : rawMax,
        rawMaxRt: rawMax,
        count: frames.length
      };
    }

    // Trigger one-shot explosion fireballs & SFX when replay crosses an event timestamp!
    function emitReplayBurstVfx(ev) {
      if (sim.particles.length > 1300) return;
      if (ev.kind === 'explosion_bomb') {
        for (let k = 0; k < 24; k++) {
          sim.particles.push({
            type: k % 3 === 0 ? 'spark' : 'fire',
            x: ev.x, y: ev.y + 0.5, z: ev.z,
            vx: (Math.random() - 0.5) * 24, vy: 3 + Math.random() * 13, vz: (Math.random() - 0.5) * 24,
            size: 1.45, ttl: 0.52, maxTtl: 0.52, color: k % 2 === 0 ? '#EF4444' : '#FACC15'
          });
        }
      } else if (ev.kind === 'explosion_missile') {
        for (let k = 0; k < 16; k++) {
          sim.particles.push({
            type: 'fire',
            x: ev.x, y: ev.y + 0.4, z: ev.z,
            vx: (Math.random() - 0.5) * 18, vy: 2 + Math.random() * 10, vz: (Math.random() - 0.5) * 18,
            size: 1.25, ttl: 0.44, maxTtl: 0.44, color: k % 2 === 0 ? '#F97316' : '#FACC15'
          });
        }
      } else if (ev.kind === 'item_pickup') {
        for (let k = 0; k < 10; k++) {
          sim.particles.push({
            type: 'spark',
            x: ev.x, y: ev.y, z: ev.z,
            vx: (Math.random() - 0.5) * 12, vy: 2 + Math.random() * 5, vz: (Math.random() - 0.5) * 12,
            size: 0.36, ttl: 0.34, maxTtl: 0.34, color: '#FACC15'
          });
        }
      }
    }

    // Binary search & 60Hz smooth pose interpolation at arbitrary replay time `rt`
    function restoreAtReplayTime(rt, dtStep = 1 / 60, onEvent = null) {
      if (frames.length === 0) return;
      const clampedRt = clamp(rt, frames[0].rt, frames[frames.length - 1].rt);

      let lo = 0, hi = frames.length - 1;
      while (lo < hi - 1) {
        const mid = (lo + hi) >> 1;
        if (frames[mid].rt <= clampedRt) lo = mid;
        else hi = mid;
      }
      const f0 = frames[lo];
      const f1 = frames[hi];
      const span = f1.rt - f0.rt;
      const u = span > 0.0001 ? clamp((clampedRt - f0.rt) / span, 0, 1) : 0;

      sim.state.time = f0.t + (f1.t - f0.t) * u;
      sim.state.racePhase = f0.phase || PHASES[f0.p ?? 1] || 'racing';
      sim.state.countdown = (f0.cd || 0) + ((f1.cd || 0) - (f0.cd || 0)) * u;
      sim.state.lightsLit = f0.lit || 0;
      sim.state.weather = typeof f0.w === 'number' ? (WEATHERS[f0.w] || 'sunny') : (f0.w || 'sunny');
      sim.state.rainIntensity = (f0.rain || 0) + ((f1.rain || 0) - (f0.rain || 0)) * u;
      sim.state.trackWetness = (f0.wet || 0) + ((f1.wet || 0) - (f0.wet || 0)) * u;
      sim.state.rainForecastSec = f0.rf ?? 120;
      sim.state.pitGateOpen = (f0.gate || 0) + ((f1.gate || 0) - (f0.gate || 0)) * u;
      sim.state.redFlagStageView = RF_STAGES[f0.rfs || 0] || 'none';
      if (cutoffPlan && clampedRt >= cutoffPlan.p7FinRt) {
        if (cutoffPlan.heroCaughtWindow && clampedRt >= cutoffPlan.heroFinRt) {
          const remAtFin = Math.max(0.1, cutoffPlan.deadlineRt - cutoffPlan.heroFinRt);
          sim.state.cutoffHud = { state: 'hero_finished', secInt: Math.ceil(remAtFin), rem: remAtFin, heroLabel: cutoffPlan.heroLabel };
          if (clampedRt >= cutoffPlan.stopRt - 0.05) sim.state.racePhase = 'finished';
        } else {
          const rem = Math.max(0, cutoffPlan.deadlineRt - clampedRt);
          sim.state.cutoffHud = { state: 'counting', secInt: Math.max(1, Math.ceil(rem)), rem, heroLabel: cutoffPlan.heroLabel };
          if (clampedRt >= cutoffPlan.stopRt - 0.05) sim.state.racePhase = 'finished';
        }
      } else {
        sim.state.cutoffHud = null;
      }

      // Reconstruct active Global Alert from compact alertLog (with v1 fallback)
      if (f0.ga !== undefined) {
        sim.state.globalAlert = f0.ga;
      } else {
        let activeAlert = null;
        for (let i = alertLog.length - 1; i >= 0; i--) {
          const al = alertLog[i];
          const elapsed = clampedRt - al.rt;
          if (elapsed >= 0 && elapsed <= al.dur) {
            activeAlert = {
              kind: al.kind,
              title: al.title,
              sub: al.sub,
              ttl: +(al.dur - elapsed).toFixed(2),
              maxTtl: al.dur,
              locators: al.locators
            };
            break;
          }
        }
        sim.state.globalAlert = activeAlert;
      }
      if (sim.state.globalAlert && (sim.state.globalAlert.kind === 'items' || sim.state.globalAlert.kind === 'bomb')) {
        const alertElapsed = (sim.state.globalAlert.maxTtl || 3.4) - (sim.state.globalAlert.ttl || 0);
        // Never hijack to high-altitude satellite view when cars are already approaching a bomb (<145m)
        const carNearBomb = sim.state.globalAlert.kind === 'bomb' && sim.bombs && sim.bombs.some(bm =>
          sim.cars.some(c => {
            if (c.hiddenInTest || c.finished || c.pitState !== 'none') return false;
            let ds = bm.s - c.s;
            if (ds < -track.totalLength * 0.5) ds += track.totalLength;
            if (ds > track.totalLength * 0.5) ds -= track.totalLength;
            return ds > -15 && ds < 145;
          })
        );
        const capOverview = sim.state.globalAlert.kind === 'bomb' ? (carNearBomb ? 0 : 1.15) : 1.65;
        sim.state.overviewCamTimer = Math.max(0, capOverview - alertElapsed);
      } else {
        sim.state.overviewCamTimer = 0;
      }

      // Reconstruct active Team Radio stack from compact radioLog (with v1 fallback)
      sim.radioFeed.length = 0;
      if (f0.radio) {
        for (const r of f0.radio) sim.radioFeed.push(r);
      } else {
        for (let i = radioLog.length - 1; i >= 0 && sim.radioFeed.length < 2; i--) {
          const r = radioLog[i];
          const maxAge = r.minor ? 4.2 : 6.2;
          if (r.rt <= clampedRt && clampedRt - r.rt <= maxAge) {
            sim.radioFeed.push(r);
          }
        }
      }

      for (let i = 0; i < sim.cars.length; i++) {
        const c = sim.cars[i];
        const a = f0.cars[i];
        const b = f1.cars[i] || a;
        if (!a) continue;

        // Avoid interpolating across teleport jumps (>25m in 33ms)
        const jump = Math.hypot(b[0] - a[0], b[2] - a[2]) > 25;
        const k = jump ? 0 : u;

        c.x = a[0] + (b[0] - a[0]) * k;
        c.y = a[1] + (b[1] - a[1]) * k;
        c.z = a[2] + (b[2] - a[2]) * k;
        c.heading = lerpAngle(a[3], b[3], k);
        c.pitch = a[4] + (b[4] - a[4]) * k;
        c.roll = a[5] + (b[5] - a[5]) * k;
        c.steerAngle = a[6] + (b[6] - a[6]) * k;
        c.wheelSpin = a[7] + (b[7] - a[7]) * k;
        c.speed = a[8] + (b[8] - a[8]) * k;
        c.tireHealth = a[9] + (b[9] - a[9]) * k;
        c.skillCharge = a[10] + (b[10] - a[10]) * k;
        c.nitroTimer = a[11];
        c.shieldTimer = a[12];
        c.bananaSpinTimer = a[13];
        c.bananaSpinPhase = a[14] + (b[14] - a[14]) * k;
        c.rank = a[15];
        c.gapToLeader = a[16];
        c.lap = a[17];
        c.sector = a[18];
        c.surface = SURFACES[a[19]] || 'tarmac';
        c.pitState = PIT_STATES[a[20]] || 'none';
        c.pitWaitRemaining = a[21];
        c.pitWaitTotal = a[22];
        c.pitRealMinutesUsed = a[23];
        c.team.pitQuotaLeft = a[24];
        c.team.scriptVersion = a[25];
        const flags = a[26];
        c.tireCompound = (flags & 1) ? 'wet' : 'slick';
        c.inSlipstream = !!(flags & 2);
        c.smoking = !!(flags & 4);
        c.onFire = !!(flags & 8);
        c.rescuedByHeli = !!(flags & 16);
        c.finished = !!(flags & 32);
        c.brake = a[27];
        c.slipAngle = a[28] || 0;
        c.overdriveTimer = a[29] || 0;
        c.miniTurboTimer = a[30] || 0;
        if (a[31] != null) c.team.pitStopsLeft = a[31];
        c.carHealth = a[32] != null ? a[32] + ((b[32] ?? a[32]) - a[32]) * k : 100;
        c.redFlagHold = !!a[33];
        c.redFlagRank = a[34] || 0;
        c.redFlagGap = a[35] || 0;
        c.redFlagRelease = a[36] ? 1 : 0;
        if (a[37] !== undefined) { // recordings made before these fields existed keep the old behaviour
          c.bestLapTime = a[37] || null;
          c.lastLapTime = a[38] || 0;
          c.finishTime = a[39] || null;
          c.rfTimeOffset = a[40] || 0;
        }

        const q = track.queryTrack(c.x, c.z);
        c.s = q.s;
        c.totalProgress = (c.lap - 1) * track.totalLength + c.s;
      }

      sim.missiles.length = 0;
      if (f0.msl) for (const m of f0.msl) sim.missiles.push({ x: m[0], y: m[1], z: m[2], heading: m[3] });

      sim.bananas.length = 0;
      if (f0.bnn) for (const b of f0.bnn) sim.bananas.push({ x: b[0], y: b[1], z: b[2], ttl: b[3], rot: b[4] || 0 });

      if (f0.obs && sim.obstacles) {
        for (let i = 0; i < Math.min(sim.obstacles.length, f0.obs.length); i++) {
          const oa = f0.obs[i];
          const ob1 = (f1.obs && f1.obs[i]) || oa;
          const ob = sim.obstacles[i];
          const jmp = Math.hypot(ob1[0] - oa[0], ob1[2] - oa[2]) > 18;
          const ok = jmp ? 0 : u;
          ob.x = oa[0] + (ob1[0] - oa[0]) * ok;
          ob.y = oa[1] + (ob1[1] - oa[1]) * ok;
          ob.z = oa[2] + (ob1[2] - oa[2]) * ok;
          ob.pitch = oa[3] + (ob1[3] - oa[3]) * ok;
          ob.roll = oa[4] + (ob1[4] - oa[4]) * ok;
          ob.state = oa[5] === 0 ? 'cooldown' : 'active';
          ob.popScale = oa[6] ?? 1.0;
        }
      }

      sim.bombs.length = 0;
      if (f0.bmb) for (const b of f0.bmb) sim.bombs.push({ x: b[0], y: b[1], z: b[2], s: b[3], latOffset: b[4] });

      sim.trackItems.length = 0;
      if (f0.itm) {
        for (const it of f0.itm) {
          sim.trackItems.push({
            id: it[0], waveId: it[1], batch: it[2], s: it[3], latOffset: it[4],
            x: it[5], y: it[6], z: it[7], type: it[8], active: true
          });
        }
      }

      sim.empWaves.length = 0;
      if (f0.emp) {
        for (const w of f0.emp) {
          sim.empWaves.push({
            x: w[0], y: w[1], z: w[2], radius: w[3], ttl: w[4],
            isBombBlast: w[5] === 1,
            isPulseArmor: w[5] === 2
          });
        }
      }

      sim.helicopters.length = 0;
      if (f0.hli) {
        for (const h of f0.hli) {
          sim.helicopters.push({
            x: h[0], y: h[1], z: h[2], heading: h[3], rotorAngle: h[4], phase: h[5],
            car: sim.cars[h[6]] || sim.cars[0]
          });
        }
      }

      // Restore skids up to clampedRt
      sim.skidSegments.length = 0;
      for (let i = skids.length - 1; i >= 0 && sim.skidSegments.length < 1600; i--) {
        if (skids[i].t <= clampedRt) {
          sim.skidSegments.push(skids[i]);
        }
      }

      // Fire discrete Explosion Fireballs & Audio SFX crossed during this playback step!
      if (dtStep > 0 && clampedRt > lastRestoredRt && (clampedRt - lastRestoredRt) < 0.35) {
        for (let i = 0; i < sfxLog.length; i++) {
          const ev = sfxLog[i];
          if (ev.rt > lastRestoredRt && ev.rt <= clampedRt) {
            emitReplayBurstVfx(ev);
            if (onEvent) onEvent(ev);
          }
        }
      }
      lastRestoredRt = clampedRt;

      // Deterministic visual VFX step for Replay & Video Export (nitro/overdrive/mini-turbo plumes, smoke, fire, wet spray, dust!)
      if (dtStep > 0) {
        stepReplayParticles(dtStep);
      }
    }

    function stepReplayParticles(dt) {
      const parts = sim.particles;
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.ttl -= dt;
        if (p.ttl <= 0) {
          parts.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.type === 'dust' || p.type === 'smoke' || p.type === 'water_spray') {
          p.size += dt * (p.type === 'water_spray' ? 0.65 : 1.35);
          p.vx *= 0.95;
          p.vz *= 0.95;
        }
      }

      if (parts.length > 1200) return;
      const wet = sim.state.trackWetness || 0;

      for (const car of sim.cars) {
        if (car.pitState !== 'none' || car.rescuedByHeli) continue;
        const nCos = Math.cos(car.heading), nSin = Math.sin(car.heading);
        const onPaved = car.surface === 'tarmac' || car.surface === 'curb';

        if (car.overdriveTimer > 0 || car.nitroTimer > 0 || car.miniTurboTimer > 0) {
          const fCol = car.overdriveTimer > 0 ? '#EC4899' : (car.nitroTimer > 0 ? '#38BDF8' : '#A855F7');
          const fSz = car.overdriveTimer > 0 ? 0.68 : (car.nitroTimer > 0 ? 0.52 : 0.44);
          for (const side of [-0.42, 0.42]) {
            parts.push({
              type: 'nitro',
              x: car.x - nCos * 2.25 - nSin * side,
              y: car.y + 0.36,
              z: car.z - nSin * 2.25 + nCos * side,
              vx: -nCos * 14, vy: 0, vz: -nSin * 14,
              size: fSz, ttl: 0.20, maxTtl: 0.20, color: fCol
            });
          }
        }
        if (wet > 0.30 && onPaved && car.speed > 14 && Math.random() < 0.55) {
          const side = Math.random() < 0.5 ? -0.84 : 0.84;
          parts.push({
            type: 'water_spray',
            x: car.x - nCos * 1.95 - nSin * side,
            y: car.y + 0.24,
            z: car.z - nSin * 1.95 + nCos * side,
            vx: (Math.random() - 0.5) * 1.6, vy: 0.9 + wet, vz: (Math.random() - 0.5) * 1.6,
            size: 0.34 + wet * 0.18, ttl: 0.30, maxTtl: 0.30, color: '#DBEAFE'
          });
        } else if ((Math.abs(car.slipAngle) > 0.16 && car.speed > 14) || (car.surface === 'mud' && car.speed > 8)) {
          parts.push({
            type: 'dust',
            x: car.x - nCos * 1.8, y: car.y + 0.22, z: car.z - nSin * 1.8,
            vx: (Math.random() - 0.5) * 2.0, vy: 1.1, vz: (Math.random() - 0.5) * 2.0,
            size: car.surface === 'mud' ? 1.1 : 0.85, ttl: 0.55, maxTtl: 0.55,
            color: car.surface === 'mud' ? '#8B5A2B' : '#E2E8F0'
          });
        }
        if (car.smoking || car.onFire) {
          parts.push({
            type: 'smoke',
            x: car.x - nCos * 1.1, y: car.y + 0.65, z: car.z - nSin * 1.1,
            vx: (Math.random() - 0.5) * 1.6, vy: 2.5, vz: (Math.random() - 0.5) * 1.6,
            size: 0.92, ttl: 0.72, maxTtl: 0.72, color: '#1F2937'
          });
        }
        if (car.onFire) {
          parts.push({
            type: 'fire',
            x: car.x - nCos * 0.9, y: car.y + 0.72, z: car.z - nSin * 0.9,
            vx: (Math.random() - 0.5) * 2.0, vy: 3.4, vz: (Math.random() - 0.5) * 2.0,
            size: 0.76, ttl: 0.32, maxTtl: 0.32, color: '#F97316'
          });
        }
      }
    }

    // Lookahead Predictive Camera Hint: rank-weighted priority so low-impact midfield events never hijack title battles!
    function scorePredictiveEvent(ev, dtAhead) {
      const car = ev.carId != null ? sim.cars[ev.carId] : null;
      const rank = (car && car.rank) ? car.rank : 12;
      const rankBonus = rank <= 2 ? 28 : (rank <= 4 ? 14 : (rank <= 6 ? 5 : 0));
      const base = ev.type === 'bomb' ? 105
        : ev.type === 'overtake' ? 98
        : ev.type === 'ram_launch' ? 92
        : ev.type === 'red_flag' ? 84
        : ev.type === 'red_flag_end' ? 82
        : ev.type === 'fire' ? ((rank <= 5 && car && car.speed * 3.6 >= 15) ? 74 : 26)
        : ev.type === 'item_drop' ? 0
        : ev.type === 'heli' ? (rank <= 2 ? 22 : 8)
        : ev.type === 'pit' ? (rank <= 2 ? 16 : 4)
        : 12;
      // Prefer imminent/active events over fading tail events
      const timingBias = dtAhead >= 0 ? 6 : Math.max(-10, dtAhead * 5);
      return base + rankBonus + timingBias;
    }

    function getPredictiveCameraTarget(rt) {
      let best = null;
      let bestScore = -1e9;
      for (const ev of timelineEvents) {
        const dtAhead = ev.t - rt;
        // Cut strictly BEFORE impact/overtake (0.9s..2.8s ahead) so viewer watches buildup + hit, NEVER late aftermath!
        if (dtAhead >= 0.9 && dtAhead <= 2.8 && ev.carId != null) {
          const sc = scorePredictiveEvent(ev, dtAhead);
          if (sc > bestScore) {
            bestScore = sc;
            best = { carId: ev.carId, closeUp: !!ev.preferCloseUp, event: ev, priority: sc };
          }
        }
      }
      return best;
    }

    function exportJsonString() {
      const teamMeta = sim.teams.map(tm => ({
        id: tm.id,
        name: tm.name,
        short: tm.short,
        primary: tm.primary,
        scriptNotes: tm.scriptNotes,
        cars: sim.cars.filter(c => c.teamIdx === tm.idx).map(c => ({
          num: c.num, driver: c.driver, stats: c.stats, skill: c.skillId
        }))
      }));
      const testMeta = (track.isTestTrack && sim.state.testExam)
        ? {
            teamIdx: sim.state.testExam.teamIdx,
            attemptNum: sim.state.testExam.attemptNum,
            carId: sim.state.testExam.carId,
            finishS: sim.state.testExam.finishS || 720,
            result: sim.state.testExam.result || null,
            carRoles: sim.cars.map(c => ({
              hiddenInTest: !!c.hiddenInTest,
              isPaceDrone: !!c.isPaceDrone,
              paceDroneSlot: c.paceDroneSlot || 0,
              isSpectatorCar: !!c.isSpectatorCar
            }))
          }
        : null;
      return JSON.stringify({
        version: 'kisa-replay-v2',
        arena: track.isTestTrack ? 'test' : 'gp',
        createdAt: new Date().toISOString(),
        teams: teamMeta,
        testMeta,
        timelineEvents,
        radios: radioLog,
        alerts: alertLog,
        sfx: sfxLog,
        skids,
        frames,
        directorOverrides,
        directorSchedule,
        lockedSegments,
        directorVariantSeed,
        issueMarkers
      });
    }

    function importJsonString(jsonStr) {
      const data = JSON.parse(jsonStr);
      if (data && data.arena && data.arena !== (track.isTestTrack ? 'test' : 'gp')) {
        throw new Error(data.arena === 'test'
          ? '这是科目三测试场的回放，请先点「🧪 科目三测试场」切过去再读取'
          : '这是五圈正赛的回放，请先点「🏁 切回五圈正赛」再读取');
      }
      if (!data || !Array.isArray(data.frames) || data.frames.length === 0) {
        throw new Error('无效的回放文件格式');
      }
      if (Array.isArray(data.teams)) {
        data.teams.forEach((tm, idx) => {
          if (!sim.teams[idx]) return;
          sim.teams[idx].scriptNotes = tm.scriptNotes || sim.teams[idx].scriptNotes;
          if (Array.isArray(tm.cars)) {
            const tCars = sim.cars.filter(c => c.teamIdx === idx);
            tm.cars.forEach((cc, ci) => {
              if (!tCars[ci]) return;
              if (cc.driver) tCars[ci].driver = cc.driver;
              if (cc.stats) tCars[ci].stats = cc.stats;
              if (cc.skill && sim.SKILLS[cc.skill]) {
                tCars[ci].skillId = cc.skill;
                tCars[ci].skillMeta = sim.SKILLS[cc.skill];
              }
            });
          }
        });
      }
      if (data.testMeta && track.isTestTrack) {
        const tm = data.testMeta;
        if (Array.isArray(tm.carRoles)) {
          tm.carRoles.forEach((cr, ci) => {
            if (!sim.cars[ci]) return;
            sim.cars[ci].hiddenInTest = !!cr.hiddenInTest;
            sim.cars[ci].isPaceDrone = !!cr.isPaceDrone;
            sim.cars[ci].paceDroneSlot = cr.paceDroneSlot || 0;
            sim.cars[ci].isSpectatorCar = !!cr.isSpectatorCar;
          });
        }
        sim.state.testExam = {
          active: false,
          teamIdx: tm.teamIdx ?? 0,
          attemptNum: tm.attemptNum ?? 1,
          carId: tm.carId ?? 0,
          finishS: tm.finishS || 720,
          progressM: 0,
          result: tm.result || null
        };
      }
      frames = data.frames;
      skids = data.skids || [];
      timelineEvents = data.timelineEvents || [];
      radioLog = data.radios || [];
      alertLog = data.alerts || [];
      sfxLog = data.sfx || [];
      directorOverrides = Array.isArray(data.directorOverrides) ? data.directorOverrides : [];
      directorSchedule = Array.isArray(data.directorSchedule) ? data.directorSchedule : [];
      lockedSegments = Array.isArray(data.lockedSegments) ? data.lockedSegments : [];
      directorVariantSeed = Number.isFinite(data.directorVariantSeed) ? data.directorVariantSeed : 0;
      issueMarkers = Array.isArray(data.issueMarkers) ? data.issueMarkers : [];
      lastRestoredRt = -999;
      sim.particles.length = 0;
      cutoffPlan = computeCutoffPlan();
      restoreAtReplayTime(frames[0].rt, 0);
      const rng = getDurationRange();
      if (data.testMeta && data.testMeta.carId != null) rng.focusCarId = data.testMeta.carId;
      return rng;
    }

    return {
      reset,
      captureStep,
      getDurationRange,
      getCutoffPlan: () => cutoffPlan,
      restoreAtReplayTime,
      getPredictiveCameraTarget,
      getTimelineEvents: () => timelineEvents,
      getDirectorOverrides: () => directorOverrides,
      setDirectorOverrides: (list) => { directorOverrides = Array.isArray(list) ? list : []; },
      getDirectorSchedule: () => directorSchedule,
      setDirectorSchedule: (list) => { directorSchedule = Array.isArray(list) ? list : []; },
      getLockedSegments: () => lockedSegments,
      setLockedSegments: (list) => { lockedSegments = Array.isArray(list) ? list : []; },
      getDirectorVariantSeed: () => directorVariantSeed,
      setDirectorVariantSeed: (v) => { directorVariantSeed = Number.isFinite(v) ? v : 0; },
      getIssueMarkers: () => issueMarkers,
      setIssueMarkers: (list) => { issueMarkers = Array.isArray(list) ? list : []; },
      getFrameCount: () => frames.length,
      exportJsonString,
      importJsonString
    };
  }

  // Draw Broadcast TV HUD directly onto the 1920x1080 Video Export Canvas (NO bottom debug buttons!)
  function drawBroadcastHudToCanvas(ctx, w, h, sim, camState, focusCarId) {
    ctx.save();
    const activeHudCars = sim.cars.filter(c => !c.hiddenInTest && !c.isSpectatorCar);
    const sorted = (activeHudCars.length > 0 ? activeHudCars : sim.cars).slice().sort((a, b) => a.rank - b.rank);
    const leader = sorted[0] || sim.cars[0];
    const exHud = sim.state.testExam || null;
    if (exHud && sim.cars[exHud.carId]) {
      exHud.progressM = Math.max(0, Math.min(exHud.finishS || 720, sim.cars[exHud.carId].s || 0));
    }
    // lap counter follows the car furthest round the track (after a red-flag restart the total-time leader can be behind)
    const roadLapHud = sim.cars.filter(c => !c.hiddenInTest).reduce((m, c) => Math.max(m, c.lap), 0);
    const dispLap = Math.min(sim.state.totalLaps, Math.max(1, roadLapHud));
    const rfStageTop = sim.state.redFlagStageView || (sim.state.redFlag ? sim.state.redFlag.stage : 'none');

    const drawGlassRect = (x, y, rw, rh, rad = 12, borderCol = 'rgba(165, 212, 255, 0.28)') => {
      ctx.fillStyle = 'rgba(12, 19, 33, 0.84)';
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(x, y, rw, rh, rad);
      ctx.fill();
      ctx.stroke();
    };

    // 1. Top Race Header Banner (Mobile-readable 1080p scale, clean spacing before 440px minimap!)
    const topW = exHud ? 880 : 840, topH = 72, topX = (w - topW) * 0.5, topY = 18;
    drawGlassRect(topX, topY, topW, topH, 16);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 26px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    const attZh = exHud ? ((exHud.attemptNum || 1) === 2 ? '二测' : '一测') : '';
    const lapStr = exHud
      ? (sim.state.racePhase === 'countdown'
        ? `🧪 测试赛道 · ${attZh}`
        : (sim.state.racePhase === 'finished' && exHud.result
          ? `🏁 测试赛道${attZh} · ${exHud.result.grade}级 (${exHud.result.totalScore}分)`
          : `🧪 进度 ${Math.round(exHud.progressM || 0)} / ${Math.round(exHud.finishS || 720)}m`))
      : (sim.state.racePhase === 'countdown'
        ? (rfStageTop === 'grid'
          ? `🚩 红旗重启 第${(sim.state.redFlag && sim.state.redFlag.restartLap) || dispLap}圈 (${sim.state.lightsLit}/5)`
          : (sim.state.lightsLit > 0 ? `🔴 发车倒计时 (${sim.state.lightsLit}/5)` : '🏎️ 发车集结'))
        : (sim.state.racePhase === 'finished' ? `🏁 冠军 ${leader.driver}` : `LAP ${dispLap} / ${sim.state.totalLaps}`));
    ctx.fillText(lapStr, topX + 26, topY + 37);
    const lapEndX = topX + 26 + ctx.measureText(lapStr).width;

    const clockX = Math.max(topX + 275, lapEndX + 24);
    ctx.fillStyle = '#BAE6FD';
    ctx.font = '800 24px "Segoe UI", sans-serif';
    ctx.fillText(formatClock(sim.state.time), clockX, topY + 37);

    const wetPct = Math.round((sim.state.trackWetness || 0) * 100);
    const wTxt = sim.state.weather === 'rain_warn'
      ? `🌧️ ${Math.ceil(sim.state.rainForecastSec)}s后雨`
      : (sim.state.weather === 'rain' ? `⛈️ 暴雨 ${wetPct}%` : (wetPct > 8 ? `🌤️ 变干 ${wetPct}%` : '☀️ 晴朗干地'));
    const weatherX = Math.max(topX + 410, clockX + 122);
    ctx.fillStyle = (sim.state.weather === 'rain' || wetPct > 30) ? '#7DD3FC' : '#FDE68A';
    ctx.font = '800 21px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText(wTxt, weatherX, topY + 37);

    ctx.fillStyle = '#FDE68A';
    ctx.font = '800 20px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(camState.isCloseUp ? '🎬 跟车特写' : '🎥 赛场全局', topX + topW - 24, topY + 37);

    // 2. Global Alert Banner (if Bomb or 3+3 Item Wave just spawned; suppress Test Track opening summary!)
    const gaNow = sim.state.globalAlert;
    const hideGaTest = gaNow && exHud && String(gaNow.title || '').includes('科目三魔鬼闯关');
    if (gaNow && gaNow.ttl > 0 && !hideGaTest) {
      const ga = gaNow;
      const aw = 820, ah = 74, ax = (w - aw) * 0.5, ay = 98;
      const isRed = ga.kind === 'bomb' || ga.kind === 'redflag';
      ctx.fillStyle = isRed ? 'rgba(69, 10, 10, 0.92)' : (ga.kind === 'redflag_end' ? 'rgba(6, 60, 44, 0.92)' : 'rgba(8, 47, 73, 0.90)');
      ctx.strokeStyle = isRed ? '#F87171' : (ga.kind === 'redflag_end' ? '#34D399' : '#38BDF8');
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.roundRect(ax, ay, aw, ah, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 21px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ga.title, w * 0.5, ay + 27);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '700 17px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillText(ga.sub, w * 0.5, ay + 53);
    }

    // 2b. GP Closing Countdown Pill (triggered after P7 crosses finish line)
    if (!exHud && sim.state.cutoffHud) {
      const ch = sim.state.cutoffHud;
      const isHero = ch.state === 'hero_finished';
      const cw = isHero ? 620 : 600, cch = 56, cx = (w - cw) * 0.5, cy = (gaNow && gaNow.ttl > 0) ? 182 : 102;
      ctx.fillStyle = isHero ? 'rgba(6, 60, 44, 0.92)' : 'rgba(69, 10, 10, 0.90)';
      ctx.strokeStyle = isHero ? '#34D399' : '#F87171';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.roundRect(cx, cy, cw, cch, 14);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '900 22px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = isHero ? '#ECFDF5' : '#FEF2F2';
      const txt = isHero
        ? `🏁 ${ch.heroLabel} 压哨冲线！(+${ch.rem.toFixed(1)}s 绝杀) · 停表完赛！`
        : `⏱️ 第7车已冲线 · 关门倒计时 ${ch.secInt}s · ${ch.heroLabel}冲刺中`;
      ctx.fillText(txt, w * 0.5, cy + 29);
    }

    // 3. Left 14-Car F1 Live Timing Tower (Grand Prix ONLY — Larger driver names, tighter status columns!)
    if (!exHud) {
      const rowStep = sorted.length > 12 ? 32 : 36;
      const twX = 20, twY = 18, twW = 406, twH = 54 + sorted.length * rowStep;
      drawGlassRect(twX, twY, twW, twH, 14);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '800 15.5px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      const rfS = sim.state.redFlagStageView || (sim.state.redFlag ? sim.state.redFlag.stage : 'none');
      const totalMode = rfS === 'grid' || rfS === 'done';
      ctx.fillText(totalMode ? '总时间排名 · 含红旗' : '实时排名 · 竞技场', twX + 14, twY + 25);
      ctx.textAlign = 'right';
      ctx.fillText(totalMode ? '轮胎/耐久/总差' : '轮胎/耐久/差距', twX + twW - 14, twY + 25);

      for (let i = 0; i < sorted.length; i++) {
        const c = sorted[i];
        const ry = twY + 42 + i * rowStep;
        if (c.id === focusCarId) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
          ctx.beginPath();
          ctx.roundRect(twX + 7, ry, twW - 14, rowStep - 2, 7);
          ctx.fill();
        }
        ctx.fillStyle = c.rank === 1 ? '#FBBF24' : (c.rank === 3 ? '#F59E0B' : '#E2E8F0');
        ctx.font = '800 15.5px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`P${c.rank}`, twX + 26, ry + rowStep * 0.5);

        ctx.fillStyle = c.team.primary;
        ctx.fillRect(twX + 45, ry + 5, 4, rowStep - 12);

        const abbr = c.team?.short || 'AI';
        ctx.font = '900 12px "Segoe UI", "Microsoft YaHei", sans-serif';
        const abbrW = Math.max(34, ctx.measureText(abbr).width + 10);
        const abbrX = twX + 54;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.strokeStyle = c.team?.primary || 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(abbrX, ry + 6, abbrW, rowStep - 13, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = c.team?.accent || c.team?.primary || '#E2E8F0';
        ctx.textAlign = 'center';
        ctx.fillText(abbr, abbrX + abbrW * 0.5, ry + rowStep * 0.5);

        ctx.fillStyle = '#F8FAFC';
        ctx.font = '800 18px "Segoe UI", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        const icon = c.onFire ? '🔥' : (c.smoking ? '💨' : c.skillMeta.icon);
        const rawD = String(c.driver || '').trim();
        const parenD = rawD.match(/\(([^)]+)\)/);
        const cleanName = (parenD && /[\u4e00-\u9fa5]/.test(parenD[1]))
          ? parenD[1].trim()
          : (rawD.replace(/^[A-Za-z0-9._\-\s·・]+/, '').trim() || rawD);
        ctx.fillText(`${cleanName} ${icon}`, abbrX + abbrW + 7, ry + rowStep * 0.5);

        const th = Math.round(c.tireHealth);
        const tDot = c.tireCompound === 'wet' ? '🔵' : '🔴';
        ctx.fillStyle = c.tireCompound === 'wet' ? '#7DD3FC' : (th > 60 ? '#6EE7B7' : (th > 32 ? '#FCD34D' : '#FCA5A5'));
        ctx.font = '700 13.5px "Segoe UI", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`${tDot}${th}%`, twX + twW - 128, ry + rowStep * 0.5);
        const hpv = Math.round(c.carHealth ?? 100);
        ctx.fillStyle = hpv >= 70 ? '#6EE7B7' : (hpv >= 35 ? '#FCD34D' : '#FCA5A5');
        ctx.fillText(`🛠${hpv}`, twX + twW - 76, ry + rowStep * 0.5);

        ctx.fillStyle = c.pitState !== 'none' ? '#FBBF24' : (c.finished ? '#CBD5E1' : '#94A3B8');
        const gapTxt = (c.pitState === 'waiting' && c.redFlagHold) ? '🚩红旗' : c.pitState !== 'none'
          ? `${c.redFlagRelease > 0 ? '🚦' : 'PIT'} ${c.pitState === 'waiting' ? c.pitWaitRemaining.toFixed(0) + 's' : ''}`
          : (c.rescuedByHeli ? '🚁救援' : (c.finished ? (i === 0 ? '🏁 冠军' : `🏁 +${c.gapToLeader.toFixed(1)}s`) : (i === 0 ? 'LEADER' : `+${c.gapToLeader.toFixed(1)}s`)));
        ctx.fillText(gapTxt, twX + twW - 12, ry + rowStep * 0.5);

        if (c.id === focusCarId && c.team && c.team.name) {
          const tagTxt = `◀ ${c.team.name}`;
          ctx.font = '900 16px "Segoe UI", "Microsoft YaHei", sans-serif';
          const tagW = ctx.measureText(tagTxt).width + 26;
          const tagX = twX + twW + 14;
          const tagY = ry - 2;
          drawGlassRect(tagX, tagY, tagW, rowStep + 2, 8, 'rgba(148, 163, 184, 0.45)');
          ctx.fillStyle = c.team.primary;
          ctx.fillRect(tagX, tagY + 4, 5, rowStep - 6);
          ctx.fillStyle = c.team.accent || '#F8FAFC';
          ctx.textAlign = 'left';
          ctx.fillText(tagTxt, tagX + 14, tagY + (rowStep + 2) * 0.5);
        }
      }
    }

    // 4. Right Team Radio Toast Cards (Grand Prix ONLY — Test Track keeps right side clean for post-production captions!)
    if (!exHud) {
      let curRadY = 338;
      sim.radioFeed.slice(0, 2).forEach(r => {
        const isMinor = !!r.minor;
        const cardW = isMinor ? 420 : 500;
        const lineCap = isMinor ? 19 : 19;
        const rawTxt = String(r.text || '');
        const l1 = rawTxt.slice(0, lineCap);
        const rest = rawTxt.slice(lineCap);
        const l2 = !isMinor && rest ? (rest.length > lineCap ? rest.slice(0, lineCap - 1) + '…' : rest) : '';
        const dispL1 = (isMinor && rest) ? rawTxt.slice(0, lineCap - 1) + '…' : l1;
        const cardH = isMinor ? 96 : (l2 ? 142 : 108);
        const cardX = w - 24 - cardW;
        drawGlassRect(cardX, curRadY, cardW, cardH, 14, r.color);
        ctx.fillStyle = r.color;
        ctx.fillRect(cardX, curRadY + 8, isMinor ? 6 : 8, cardH - 16);
        ctx.font = `${isMinor ? '800 17.5px' : '900 20px'} "Segoe UI", "Microsoft YaHei", sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillText(`[${r.short}] ${r.speaker}`, cardX + 20, curRadY + (isMinor ? 28 : 30));
        ctx.fillStyle = '#E2E8F0';
        ctx.textAlign = 'right';
        ctx.fillText(r.tag || '', cardX + cardW - 16, curRadY + (isMinor ? 28 : 30));
        ctx.fillStyle = isMinor ? '#CBD5E1' : '#F8FAFC';
        ctx.font = `700 ${isMinor ? '19.5px' : '22.5px'} "Segoe UI", "Microsoft YaHei", sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillText(dispL1, cardX + 20, curRadY + (isMinor ? 66 : 70));
        if (l2) ctx.fillText(l2, cardX + 20, curRadY + 105);
        curRadY += cardH + 12;
      });
    }

    // 5. Bottom-Right Focus Car Telemetry Card (Grand Prix ONLY — keeps Test Track uncluttered!)
    if (!exHud) {
      const fc = sim.cars[focusCarId] || sim.cars[0];
      const tcW = 420, tcH = 224, tcX = w - tcW - 24, tcY = h - tcH - 22;
      drawGlassRect(tcX, tcY, tcW, tcH, 15);

      ctx.fillStyle = fc.team.primary;
      ctx.font = '800 18px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`#${fc.num} ${fc.driver}`, tcX + 18, tcY + 28);

      ctx.fillStyle = '#BAE6FD';
      ctx.font = '700 14.5px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${fc.team.short} 进站:${fc.team.pitStopsLeft ?? 3}/3 · v${fc.team.scriptVersion}`, tcX + tcW - 18, tcY + 28);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 48px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${Math.round(fc.speed * 3.6)}`, tcX + 18, tcY + 76);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 15.5px "Segoe UI", sans-serif';
      ctx.fillText('KM/H', tcX + 114, tcY + 83);

      ctx.fillStyle = fc.inSlipstream ? '#67E8F9' : '#38BDF8';
      ctx.font = '700 16px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(fc.inSlipstream ? '💨 尾流追击中' : `S${fc.sector} 赛段`, tcX + tcW - 18, tcY + 76);

      const drawMiniBar = (by, lbl, pct, col, valTxt) => {
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '700 15px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(lbl, tcX + 18, by);
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.beginPath();
        ctx.roundRect(tcX + 118, by - 5, 214, 11, 5);
        ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(tcX + 118, by - 5, 214 * clamp(pct / 100, 0, 1), 11, 5);
        ctx.fill();
        ctx.fillStyle = '#F8FAFC';
        ctx.textAlign = 'right';
        ctx.fillText(valTxt, tcX + tcW - 18, by);
      };
      const tPct = Math.round(fc.tireHealth);
      drawMiniBar(
        tcY + 118,
        fc.tireCompound === 'wet' ? '🔵 全雨胎' : '🔴 干地胎',
        tPct,
        fc.tireCompound === 'wet' ? '#0EA5E9' : (tPct > 60 ? '#10B981' : (tPct > 32 ? '#F59E0B' : '#EF4444')),
        `${tPct}%`
      );
      const skPct = Math.round((fc.skillCharge / fc.skillMaxCd) * 100);
      const hpPct = Math.round(fc.carHealth ?? 100);
      drawMiniBar(tcY + 148, '🛠️ 车辆耐久', hpPct, hpPct >= 70 ? '#10B981' : (hpPct >= 35 ? '#F59E0B' : '#EF4444'), hpPct < 35 ? `${hpPct}% 冒烟` : `${hpPct}%`);
      drawMiniBar(tcY + 178, `${fc.skillMeta.icon} ${fc.skillMeta.name}`, skPct, skPct >= 100 ? '#FBBF24' : '#38BDF8', skPct >= 100 ? '就绪!' : `${skPct}%`);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '700 14.5px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`极速:${fc.stats.speed} · 稳定:${fc.stats.stability} · 操控:${fc.stats.handling} · 充能:${fc.stats.charge}`, tcX + 18, tcY + 208);
    }

    // 6. Red flag standings card (procession / pause / staged release)
    const rfStage = sim.state.redFlagStageView || (sim.state.redFlag ? sim.state.redFlag.stage : 'none');
    if (rfStage === 'procession' || rfStage === 'paused' || rfStage === 'grid') {
      const ranked = sim.cars.filter(c => !c.hiddenInTest && c.redFlagRank).sort((a, b) => a.redFlagRank - b.redFlagRank);
      const cw = 560, rh = 25, ch = 48 + ranked.length * rh;
      const cx = (w - cw) * 0.5, cy = 136;
      drawGlassRect(cx, cy, cw, ch, 12, '#F87171');
      ctx.fillStyle = '#FCA5A5';
      ctx.font = '900 17px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(rfStage === 'grid' ? '🚦 红旗重启 · 同一起跑线 · 差距计入总时间' : '🚩 红旗时排名 · 全场驶入维修区', w * 0.5, cy + 24);
      ranked.forEach((c, i) => {
        const ry = cy + 46 + i * rh;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '800 14px "Segoe UI", sans-serif';
        ctx.fillText(`P${c.redFlagRank}`, cx + 18, ry + 8);
        ctx.fillStyle = c.team.primary;
        ctx.fillRect(cx + 60, ry - 1, 5, 18);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '700 14px "Segoe UI", "Microsoft YaHei", sans-serif';
        ctx.fillText(`#${c.num} ${c.driver.split(' ')[0]}`, cx + 74, ry + 8);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#94A3B8';
        ctx.fillText(c.redFlagRank === 1 ? '领跑' : `+${(c.redFlagGap || 0).toFixed(1)}s`, cx + cw - 150, ry + 8);
        let st;
        if (rfStage === 'grid') {
          st = `修满 · 新${c.tireCompound === 'wet' ? '雨胎' : '干胎'}`;
        } else if (rfStage === 'releasing') {
          st = c.pitState === 'waiting' ? `出站 ${c.pitWaitRemaining.toFixed(1)}s` : (c.pitState === 'exiting' ? '出站中' : '已出站');
        } else {
          st = (c.pitState === 'waiting' && c.redFlagHold) ? '已停好' : (c.rescuedByHeli ? '🚁吊装' : '驶入中');
        }
        ctx.fillStyle = '#FDE68A';
        ctx.fillText(st, cx + cw - 18, ry + 8);
      });
    }

    // 7. Proving Ground ("科目三") Final Broadcast Scorecard Overlay on 1080p Export (Mobile-Readable Scale!)
    if (exHud && exHud.result && sim.state.racePhase === 'finished') {
      const r = exHud.result;
      const cw = 840, ch = 440, cx = (w - cw) * 0.5, cy = 128;
      drawGlassRect(cx, cy, cw, ch, 20, r.teamColor || '#F59E0B');
      ctx.fillStyle = r.teamColor || '#F59E0B';
      ctx.font = '900 31px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${r.teamName} (${r.driver}) · 第 ${r.attemptNum}/2 次`, cx + 32, cy + 52);
      ctx.fillStyle = '#FDE68A';
      ctx.font = '800 22.5px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillText(`${r.badge} · 综合总分 ${r.totalScore} / 100`, cx + 32, cy + 92);

      // Large Mobile-Readable Grade Stamp
      ctx.fillStyle = r.grade === 'S' ? '#F59E0B' : (r.grade === 'A' ? '#10B981' : (r.grade === 'B' ? '#0EA5E9' : '#EF4444'));
      ctx.beginPath();
      ctx.roundRect(cx + cw - 134, cy + 24, 102, 102, 18);
      ctx.fill();
      ctx.fillStyle = '#09090B';
      ctx.font = '900 68px "Segoe UI", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(r.grade, cx + cw - 83, cy + 79);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '800 22px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`⏱️ 用时: ${r.finished ? r.timeSec + 's' : '未完赛'} (${r.peakKmh}km/h)   |   ⚖️ 超靶车: ${r.dronesPassed ?? 0}/2   |   💣 避弹: ${r.bombsDodged}/3`, cx + 32, cy + 160);
      ctx.fillText(`🚧 撞路障: ${r.obstacleHits || 0} 次   |   🎁 抢道具: ${r.itemsPicked}/3   |   🛞 小喷: ${r.miniTurbos} 次 · 擦墙: ${r.wallHits} 次`, cx + 32, cy + 206);

      ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cx + 32, cy + 248, cw - 64, 156, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FEF3C7';
      ctx.font = '700 21px "Segoe UI", "Microsoft YaHei", sans-serif';
      const roastFull = `⚖️ 千问判词：${r.roast || ''}`;
      const rCap = 34;
      const rl1 = roastFull.slice(0, rCap);
      const rest1 = roastFull.slice(rCap);
      const rl2 = rest1.slice(0, rCap);
      const rest2 = rest1.slice(rCap);
      const rl3 = rest2 ? (rest2.length > rCap ? rest2.slice(0, rCap - 1) + '…' : rest2) : '';
      ctx.fillText(rl1, cx + 52, cy + 290);
      if (rl2) ctx.fillText(rl2, cx + 52, cy + 328);
      if (rl3) ctx.fillText(rl3, cx + 52, cy + 366);
    }

    ctx.restore();
  }

  function pickSupportedVideoMime(withAudio = false, targetHeight = 1080) {
    const hiResAudio = targetHeight > 1080 ? [
      { mime: 'video/mp4;codecs=avc1.640034,mp4a.40.2', ext: 'mp4' },
      { mime: 'video/mp4;codecs=avc1.640033,mp4a.40.2', ext: 'mp4' }
    ] : [];
    const hiResVideo = targetHeight > 1080 ? [
      { mime: 'video/mp4;codecs=avc1.640034', ext: 'mp4' },
      { mime: 'video/mp4;codecs=avc1.640033', ext: 'mp4' }
    ] : [];
    const audioCandidates = [
      ...hiResAudio,
      { mime: 'video/mp4;codecs=avc1.64002A,mp4a.40.2', ext: 'mp4' },
      { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
      { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
      { mime: 'video/webm', ext: 'webm' }
    ];
    const videoOnlyCandidates = [
      ...hiResVideo,
      { mime: 'video/mp4;codecs=avc1.64002A', ext: 'mp4' },
      { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp9', ext: 'webm' },
      { mime: 'video/webm;codecs=vp8', ext: 'webm' },
      { mime: 'video/webm', ext: 'webm' }
    ];
    const list = withAudio ? audioCandidates : videoOnlyCandidates;
    if (typeof MediaRecorder !== 'undefined') {
      for (const c of list) {
        if (MediaRecorder.isTypeSupported(c.mime)) return c;
      }
    }
    return { mime: 'video/webm', ext: 'webm' };
  }

  return {
    buildAiCompetitionPrompt,
    parseAiReplyText,
    createReplayRecorder,
    drawBroadcastHudToCanvas,
    pickSupportedVideoMime,
    formatClock
  };
})();
