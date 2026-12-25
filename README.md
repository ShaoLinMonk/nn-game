# 四季别墅闯关游戏

面向小朋友的密室逃脱式点击闯关游戏：4 栋别墅 × 6 个房间 = 24 关。三位 19 岁的同龄好友偶然发现别墅里藏着一间隐藏屋子，进去后机关自动关闭，只能靠线索链打开后面的门，一间接一间往深处走——冬天最诡异，真相温暖，全程无失败惩罚、无倒计时。

## 快速试玩

直接用浏览器打开根目录下的 [index.html](index.html) 即可进入选关首页（支持本地 `file://` 直开与静态站点部署，自动通过 `localStorage` 保存解谜进度与房间徽章）：

- [index.html](index.html) — 四季别墅选关首页与徽章收集册
- [level1.html](level1.html) — S1-01《关上的暗室》（5 步，教学关）
- [level2.html](level2.html) — S1-02《停摆的晚宴钟》（7 步，进阶关）

## 目录结构

```text
nn-game/
├── index.html                  # 选关门户与徽章收集页
├── level1.html                 # 春季第 1 关：S1-01《关上的暗室》
├── level2.html                 # 春季第 2 关：S1-02《停摆的晚宴钟》
├── src/
│   ├── styles/game.css         # 跨关卡通用界面与动画样式
│   └── scripts/engine.js       # 通用解谜引擎（角色切换、观察模式、三级提示、90秒自动提示、语音朗读、存档）
├── assets/
│   ├── common/                 # 跨关复用运行时素材（角色头像、放大镜/手账图标、石阶通道）
│   └── levels/
│       ├── s1-01/              # S1-01 专属场景与道具贴图
│       └── s1-02/              # S1-02 专属场景与道具贴图
└── docs/
    ├── GAME_DESIGN.md          # 完整游戏设计文档
    └── settings/               # 三位角色三视图、四季合影与美术设定参考（非运行时加载）
```

## 设计与美术文档

- 完整游戏设计：[docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)
- 角色与四季设定参考：[docs/settings/README.md](docs/settings/README.md)
  - `docs/settings/yigao/`、`docs/settings/yiyi/`、`docs/settings/secretary/`：春装三视图 `turnaround.png` 与角色设定 `README.md`
  - `docs/settings/seasons/`：四季合影 `01-spring.png` ～ `04-winter.png`
