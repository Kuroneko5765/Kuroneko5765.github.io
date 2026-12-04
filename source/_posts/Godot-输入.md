---
title: Godot-输入
date: 2026-12-04 14:40:59
categories: Learning
tags: [Gamer's, Godot]
---
# Godot 输入
- 输入行为会调用节点的 `_Input()`、`_UnhandledInput()`、`_GuiInput()` 等方法。也可以在 `_Process()` 中监测输入，即状态轮询。前者适合单次触发的输入（如按下装置开关），后者适合持续判定的输入（如移动）。

## 输入事件 InputEvent
- `InputEvent` 是 Godot 中用于封装所有用户输入动作的**抽象基类**，继承自 `Resource`。每当有输入行为，引擎就根据输入硬件实例化一个 `InputEvent` 子类对象。

### 键盘输入事件 InputEventKey
- `KeyCode` 用于实际按键输入，对于不同键盘布局，输入可能不同。例如 QWERTY 键盘第二个键为 `Key.W`，而 AZERTY 键盘第二个键为 `Key.Z`。
- `PhysicalKeycode` 用于物理按键输入，对于任何键盘布局输入都相同。例如 QWERTY 键盘和 AZERTY 键盘的第二个键均为 `Key.W`。
- `CtrlPressed` 等用于判定组合键。
- `Echo` 或 `IsEcho()` 返回 `bool` 值。当用户长按某个键时，操作系统会不断发送重复按键信号。`keyEvent.Echo == true` 表示这是系统自动连发的，而非玩家重新按下的。
- `Pressed` 或 `IsPressed()` 返回 `bool` 值，表示按键是否按下。
```csharp
public override void _UnhandledInput(InputEvent @event)
{
    if (@event is InputEventKey keyEvent && keyEvent.Pressed && !keyEvent.Echo)
    {
        // Ctrl + S 保存游戏
        if (keyEvent.Keycode == Key.S && keyEvent.CtrlPressed)
        {
            GD.Print("保存游戏");
        }
        // 按物理按键 J 攻击
        if (keyEvent.PhysicalKeycode == Key.J)
        {
            GD.Print("攻击");
        }
    }
}
```

### 鼠标按键输入事件 InputEventMouseButton
- 继承自 `InputEvent`。包含了鼠标左右键、侧键、滚轮的输入。通过 `ButtonIndex` 枚举来区分。
```csharp
public override void _UnhandledInput(InputEvent @event)
{
    if (@event is InputEventMouseButton mouseButton && mouseButton.Pressed)
    {
        if (mouseButton.ButtonIndex == MouseButton.Left)
        {
            GD.Print("攻击");
        }
        if (mouseButton.ButtonIndex == MouseButton.WheelUp)
        {
            GD.Print("切换道具");
        }
    }
}
```
### 鼠标移动事件 InputEventMouseMotion
- 继承自 `InputEvent`。
- `Relative` 为鼠标相对上一帧移动的像素偏移量（`Vector2`）。可用于 3D 游戏视角旋转。
- `Position`/`GlobalPosition` 为鼠标在当前 Viewport 的像素坐标。
- `Velocity` 为鼠标移动的**瞬时速度**。 
- `ButtonMask` 为鼠标按键掩码，使用位运算。
  - 例如 `if((mouseMotion.ButtonMask & ButtonMask.Left) == ButtonMask.Left)` 可判断鼠标左键是否按住。
- 下面实现了拖动一个 `Area2D` 物体。
```csharp
public partial class DraggableObject2D : Area2D
{
    private bool _isDragging = false;
    private Vector2 _dragOffset = Vector2.Zero;

    public override void _Ready()
    {
        // 连接 Area2D 自带的输入事件信号，用于检测鼠标是否点中了该物体
        InputEvent += OnInputEvent;
    }

    // 检测鼠标在物体内部按下
    private void OnInputEvent(Node viewport, InputEvent @event, long shapeIdx)
    {
        if (@event is InputEventMouseButton mouseBtn && mouseBtn.ButtonIndex == MouseButton.Left && mouseBtn.Pressed)
        {
            _isDragging = true;
            // 记录物体中心与鼠标点击位置的差值，防止拖动瞬间物体中心“瞬移”吸附到鼠标上
            _dragOffset = GlobalPosition - GetGlobalMousePosition();
            GetViewport().SetInputAsHandled();
        }
    }

    // 检测全局鼠标松开（必须写在 _Input 或 _UnhandledInput 中，防止鼠标甩出物体范围后松开导致卡住）
    public override void _Input(InputEvent @event)
    {
        if (_isDragging && @event is InputEventMouseButton mouseBtn && mouseBtn.ButtonIndex == MouseButton.Left && !mouseBtn.Pressed)
        {
            _isDragging = false;
        }
    }

    // 拖动过程中每帧更新位置
    public override void _Process(double delta)
    {
        if (_isDragging)
        {
            GlobalPosition = GetGlobalMousePosition() + _dragOffset;
        }
    }
}
```

## 输入映射 InputMap
- `InputMap` 是一个全局单例，用于注册**抽象动作**。将硬件按键转映射为抽象动作。例如用 `"jump"` 来指代 `Space` 按键。这样做可以根据不同设备或个人喜好为同样的行为绑定不同的按键。
- 在 *项目设置/输入映射* 中可以设置动作。也可以在代码中设置。
```csharp
private void Setup()
{
    // 注册一个动作
    if (InputMap.HasAction("jump"))
    {
        // 第二个参数为死区，一般用于手柄输入时忽略微小输入
        InputMap.AddAction("jump", 0.2f);
    }
    // 添加输入事件
    var keyEvent = new InputEventKey
    {
        PhysicalKeycode = Key.Space
    };
    // 将输入事件绑定到动作，可以绑定多个
    InputMap.ActionAddEvent("jump", keyEvent);
}
public override void _UnhandledInput(InputEvent @event)
{
    // 检测动作是否触发
    if (@event.IsActionPressed("jump"))
    {
        GD.Print("触发跳跃");
    }
}
```

## 输入的接收顺序
- 有 `_Input()`、`_GuiInput()`、`_UnhandledInput()` 三个输入触发方法，它们按这里描述的顺序依次触发。另有一个不常用的 `_UnhandledKeyInput()`，在 `_GuiInput()` 与 `_UnhandledInput()` 之间触发。
- 如果输入事件被某个方法内部**消费**，则传不到下一个方法。
  - `_Input()` 和 `_UnhandledInput()` 通过 `GetViewport.SetInputAsHandled()` 来消费输入事件。
  - `_GuiInput()` 通过 `AcceptEvent()` 来消费。
- 节点在场景树中越**靠下**，它的输入触发方法越早触发。即后加入场景的节点先触发。

## 碰撞体 Collision 独有输入
- 使用 `_InputEvent()` 方法，或使用 `InputEvent` 信号，可以检测**鼠标**在碰撞体上的输入。该方法的触发顺序位于 `_UnhandledInput()` 之后。
  - 注意 `InputEvent` 并不是上面讨论的抽象基类，而是碰撞体拥有的一个属性。
- 下面用 `_InputEvent()` 方法展示了碰撞体如何接收输入。
```csharp
public partial class ClickableItem : Area2D
{
    public override void _InputEvent(Viewport viewport, InputEvent @event, int shapeIdx)
    {
        if (@event is InputEventMouseButton mouseBtn && mouseBtn.Pressed)
        {
            if (mouseBtn.ButtonIndex == MouseButton.Left)
            {
                GD.Print($"点中了物体 {Name} 的第 {shapeIdx} 号碰撞形状！");
                // 标记事件已处理，防止穿透点中叠在下面的其他物体
                viewport.SetInputAsHandled();
            }
        }
    }
}
```
- 下面用 `InputEvent` 信号的方法展示。
```csharp
public partial class BoardManager : Node2D
{
    public override void _Ready()
    {
        Area2D card = GetNode<Area2D>("CardArea2D");
        // 让碰撞体的 InputEvent 信号订阅一个方法
        card.InputEvent += (viewport, @event, shapeIdx) =>
        {
            if (@event is InputEventMouseButton btn && btn.Pressed && btn.ButtonIndex == MouseButton.Left)
            {
                GD.Print($"点中了物体 {Name} 的第 {shapeIdx} 号碰撞形状！");
                // 标记事件已处理，防止穿透点中叠在下面的其他物体
                viewport.SetInputAsHandled();
            }
        };
    }
}
```
# TODO
- 手柄、移动设备的输入