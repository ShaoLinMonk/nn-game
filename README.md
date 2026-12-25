# 四季别墅闯关游戏

面向小朋友的密室逃脱式点击闯关游戏：4 栋别墅 × 6 个房间 = 24 关。三位 19 岁的同龄好友偶然发现别墅里藏着一间隐藏屋子，进去后机关自动关闭，只能靠线索链打开后面的门，一间接一间往深处走——冬天最诡异，真相温暖。

- 完整设计：[GAME_DESIGN.md](GAME_DESIGN.md)
- 可玩原型（直接用浏览器打开即可，通关后可点击跳转下一关）：
  - [level1.html](level1.html) — S1-01《关上的暗室》（5 步，教学关）
  - [level2.html](level2.html) — S1-02《停摆的晚宴钟》（7 步，进阶关）
- 角色与美术参考：[settings/README.md](settings/README.md)
  - `settings/yigao/`、`settings/yiyi/`、`settings/secretary/`：各含春装三视图 `turnaround.png` 与角色说明 `README.md`
  - `settings/seasons/`：四季合影 `01-春季合影.png` ～ `04-冬季合影.png`
- 场景与道具贴图：`assets/`
  - `bedroom_spring.jpg`（第一关暗室主场景）、`dining_spring.jpg`（第二关餐厅暗室主场景）、`hidden_passage.jpg`（门后石阶通道）
  - `props/`（第一关道具：放大镜、铜钥匙、红笔、木盒、照片、四色积木、门闩销、手账、徽章）
  - `props2/`（第二关道具：铜铃、银餐刀、花茶包、柠檬片、苹果派、可可粉、银壶、旧菜单、餐厅徽章）
  - `avatars/`（从三视图正面裁出的三位角色透明底圆形头像，用于 HUD、角色卡与对话气泡）
