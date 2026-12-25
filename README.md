# 四季别墅闯关游戏

面向小朋友的治愈系冒险与解谜游戏，包含**四季冒险主线**（斜俯视跟随镜头、单人操控 + 两名伙伴自动保护、零攻击纯躲避救援）以及保留的**隐藏之屋独立解谜小游戏**。全程无攻击、无伤害、无失败惩罚。

## 快速试玩入口

用浏览器打开根目录下的 [index.html](index.html) 即可进入首页（同时支持本地 HTTP 服务或 `file://` 直开）：

- [index.html](index.html) — 游戏门户首页与徽章收集册
- [spring-rescue.html](spring-rescue.html) — **四季冒险主线首关：《春季花园 · 兔子回家》**（斜俯视实时躲避与双兔救援）
- [level1.html](level1.html) — 独立解谜小游戏 01：S1-01《关上的暗室》（5 步线索链）
- [level2.html](level2.html) — 独立解谜小游戏 02：S1-02《停摆的晚宴钟》（7 步线索链）

## 目录结构

```text
nn-game/
├── index.html                  # 门户首页（主线入口 + 独立解谜入口 + 徽章记录）
├── spring-rescue.html          # 四季冒险主线首关：《春季花园 · 兔子回家》
├── level1.html                 # 独立解谜 01：S1-01《关上的暗室》
├── level2.html                 # 独立解谜 02：S1-02《停摆的晚宴钟》
├── src/
│   ├── styles/
│   │   ├── rescue.css          # 春季花园救援 HUD、虚拟摇杆与窄屏适配样式
│   │   └── game.css            # 首页与独立解谜小游戏通用样式
│   └── scripts/
│       ├── rescue-art.js       # 春季花园 2.5D 斜俯视地图、春装三角色、兔子与毛球怪渲染
│       ├── rescue-game.js      # 队伍路径跟随、三技能与错峰自动保护、视线追逐与恢复逻辑
│       └── engine.js           # 独立解谜小游戏通用引擎
├── assets/
│   ├── common/                 # 通用角色头像、技能图标与通道场景
│   └── levels/                 # S1-01 / S1-02 专属场景与道具贴图
└── docs/
    ├── SPRING_RESCUE.md        # 《春季花园 · 兔子回家》设计与试玩验收要求
    ├── GAME_DESIGN.md          # 早期世界观与隐藏之屋解谜设计文档
    └── settings/               # 三位角色春装三视图、四季合影与设定参考
```

## 设计与美术文档

- 春季花园主线救援设计：[docs/SPRING_RESCUE.md](docs/SPRING_RESCUE.md)
- 隐藏之屋解谜设计文档：[docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)
- 角色与四季设定参考：[docs/settings/README.md](docs/settings/README.md)
