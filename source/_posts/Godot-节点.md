---
title: Godot-节点
date: 2026-12-04 13:36:34
categories: Learning
tags: [Gamer's, Godot]
---
# Godot 节点
Godot 以**节点**为核心，构建节点树作为游戏场景。
`Node` 是所有游戏对象的基类。拥有一些由 Godot 提供的方法。
## 通用节点方法
### void _Ready()
当节点自身及其所有子节点都加入场景树，并且所有子节点的 `_Ready()` 方法都调用完毕后，**仅一次**调用节点自身的 `_Ready()` 方法。

### void _EnterTree()
**每当**节点自身被加入场景树时调用。由于加入场景树的顺序是由父到子，所以 `_EnterTree()` 的调用也是先父再子的，与 `_Ready()` 方法相反。
- 从对象池拿出物体时，对物体初始化常使用该方法。

### void _Process(double delta)
每个**渲染帧**调用一次。参数 `delta` 为距离上一个渲染帧经过的时间。适用于相机跟随、UI 等需要**实时渲染变化**的节点。

### void _PhysicsProcess(double delta)
每个**物理帧**调用一次，即固定一秒调用 60 次。`delta` 值也为恒定的，即 1/60。适用于**依赖物理引擎**的节点。

### void _Input(InputEvent @event)
最早监测输入的方法。只要有输入就调用，不管是否被消费。参数 `@event` 为该方法被调用时的输入事件。适用于**全局按键**，如 `Esc` 键退出、`F11` 全屏等。

### void _UnHandledInput(InputEvent @event)
当事件未被 `_Input()`、`_GuiInput()` 消费时，才调用该方法接收输入。适用于游戏的**交互逻辑**。

## Node2D
用于一般的 2D 游戏对象。
### Parallax2D
用于创建**视差滚动背景**的节点。也可用于**无限重复**的纹理图或精灵图，如无限地板。
- 使用 `ScrollScale` 可以在相机移动时，使该节点以不同的速度移动，形成相对速度，从而制作出景深感。
- 使用 `Repeat` 相关功能可实现无限重复的效果。`RepeatSize` 代表重复单元纹理的大小，`RepeatTimes` 代表一次出现在画面中重复纹理的数量，`AutoScroll` 代表节点自动滚动的速度。
## Control
一般用于 UI。