---
title: 从 Microsoft To Do 迁移到 Todoist
date: 2026-12-09T07:42:27.834Z
tags: [Todoist, 小工具, microsoft]
---
## 前言

前段时间微软宣布了一个十分悲伤的消息，Microsoft To Do 将于 2027 年 6 月 30 日退役，企业和学校用户将转向 Microsoft Planner，至于我们这些使用个人 Microsoft Account 的用户嘛……Planner 压根就不支持个人账号，个人用户直接 Free 了

[微软官方公告](https://support.microsoft.com/en-us/planner/to-do-to-planner)

![to-do-to-planner](transfer-to-todoist/to-do-to-planner.webp)

我之前一直在使用 Microsoft To Do + Outlook Calendar 这一套东西，主要还是因为微软的服务在国内能正常使用，而且跨平台做得十分好。加上 Outlook 本身就是我的主力日历，这个消息使得我十分的悲伤。

不过既然微软自己都不打算做了，那就只能提前找个下家了。

## 寻找 Microsoft To Do 的替代品

其实我的要求也……没有多高（小声），也就……：

- 在中国大陆能够正常使用
- 能够覆盖 Microsoft To Do 的基本功能，包括子任务、重复任务、自定义提醒等
- 支持主流操作系统，最好连 Linux 也有
- 能够和 Outlook Calendar 联动
- 在 ChatGPT 里面有连接器，方便直接让 GPT 帮我管理任务

第一条直接筛掉 Google Tasks，最后两个要求直接筛掉了市面上绝大部分的 To Do 软件。

在和 GPT 进行了不知道多少轮的讨论之后，最后符合我大部分要求的也就剩下了两个软件，Todoist 和 TickTick（滴答清单国际版）。

## Todoist 的使用体验

有一说一，从 Microsoft To Do 切到 Todoist 之后，我才发现原来一个 To Do 软件还能有这么多东西。

![clipboard-20261209-155927.png](transfer-to-todoist/todoist.png)

Todoist 的 Project 可以进一步通过 Section 进行划分，也可以通过 Label、Filter、Priority 等方式对任务进行组织。相比 Microsoft To Do 单纯通过 List 来组织任务，这一套东西还是灵活不少的

此外，Todoist 的 Quick Add 做得非常舒服，直接在输入任务名称的时候通过自然语言输入日期、时间、优先级等信息就好了，不需要创建完任务之后再挨个去点

还有一个对我来说非常重要的东西，就是 Todoist 在 ChatGPT 里面有官方连接器。我现在可以直接让 GPT 根据一些资料整理出任务，然后批量创建 Project、Task 和 Subtask，甚至直接根据现有任务的完成情况重新安排任务

比如最近备考雅思的时候，我就直接让 GPT 根据历史机经的命中频率整理阅读文章的练习优先级，然后把这些文章扔进我的 Todoist 里面，需要精读的文章再额外创建“做题”和“精读”两个子任务。之后更新预测的时候，GPT 也可以直接读取我已经完成的任务

这部分的体验还是相当舒服的

当然，Todoist 本身的 UI 和交互也是我非常喜欢的，尤其是后面试过 TickTick 之后，我对这一点有了更加深刻的认识……

## 然后我看了一眼价格

Todoist Pro，60 USD/year，折合人民币…… 420！

为了对比，我还特地去查了一下 MS Office 的价格，Microsoft 365 个人版一年才 398 元，家庭版也就 498 元

不是，合着你一个 To Do 怎么卖得比 Office 还贵啊？？？

而且我发现，Todoist 免费版里面有一些我认为对于 To Do 软件来说十分基础的功能，居然也是付费的

比如自定义提醒，我想在某个任务到期的前几天提醒我一下，这在 Microsoft To Do 里面是个再正常不过的功能，但是在 Todoist 里面需要 Pro

此外还有：

- 自定义任务的 Duration
- 独立的 Deadline 字段
- Calendar Layout
- 更多的 Project 和 Filter

Deadline 倒是无所谓，我直接把 Date 当作 Deadline 用就好了，Project 的数量对我目前来说也够用，但是自定义提醒这个东西实在是有点难受

于是我又开始找平替了

## 短暂地尝试了一下 TickTick

TickTick 价格是 168 元一年，而且还有 7 天的免费试用

在功能上，TickTick 甚至比 Todoist 多了不少东西，包括番茄钟、习惯追踪、四象限等等。ChatGPT 里面也有官方连接器，我还专门让 GPT 测试了一下读写功能，甚至对比了一下两个连接器开放的 API

从功能层面上看，TickTick 确实是一个十分不错的选择

但是实际用起来之后……

只能说用多了细糠再来用 TickTick，还是有点残忍了，Todoist 的 UI、操作真的比 Ticktick 好太多了

此外我还发现 TickTick 对 Google Calendar 和 Outlook Calendar 的支持程度是不一样的，Google Calendar 有完整的集成，而 Outlook 更多还是通过日历订阅的方式进行联动

对于我这种以 Outlook 作为主力日历的用户来说，还是 Todoist 的集成方式更加舒服

不过为了这个体验每年多花 252 元，我又实在是有点舍不得。毕竟现在我让大肥鱼在梁文锋的时段帮我改两个 BUG 也就花个 7 毛钱左右

于是在一番折腾之后，我发现了一个十分神金的解决方案

## 利用日历集成实现部分 Todoist Pro 功能

Todoist 本身是支持与 Outlook Calendar 和 Google Calendar 进行集成的，而且这一部分功能可以在免费版使用

在 Todoist 的 Settings 中找到 Calendars，登录 Outlook 账号，然后打开以下两个选项：

- Sync tasks to calendar
- Sync all-day tasks

这样 Todoist 就会在 Outlook 里面创建一个叫做 Todoist 的独立日历，并将带有日期的任务同步过去

这里有一个非常有意思的地方，Todoist 的这个日历集成是支持反向同步的，也就是说，如果我在 Outlook Calendar 里面修改一个已经同步过来的任务的时间，这个修改也会被同步回 Todoist

而我本身在 macOS 和 iOS 上都是直接通过系统自带的 Calendar 接入 Outlook 账号的

于是事情开始变得有意思起来了

### Duration

Todoist 免费版不允许直接设置自定义 Duration，只能 1 个小时，但是 Calendar 可没有这个限制！

于是我直接在 Calendar 里面修改了一下对应 Event 的结束时间，将 Duration 改成了 1.5 小时

然后回到 Todoist 看了一眼

诶，还真给同步回去了。

Todoist 的后端正常接受了由日历同步服务写入的 Duration，并且客户端也能够正常显示这个值，只不过我在 Todoist 客户端里面直接修改 Duration 的时候，依旧会弹出让我开通 Pro 的界面

从技术层面上来说，这应该是 Todoist 的客户端编辑路径和日历同步路径对会员权益的处理方式不同。毕竟如果要保证 Calendar Integration 的完整性，外部 Event 的开始时间和结束时间总得有个地方存吧

至于 Calendar Layout……直接用系统自带的 Calendar 就好了，反正我本来也习惯在那里面看日程

### 自定义提醒

这部分就更好笑了

虽然 Todoist 的自定义提醒是付费的，但是同步到 Outlook 里面之后，它本质上就是一个普通的 Calendar Event

而 Calendar Event 本身是可以设置 Alert 的

比如在 macOS Calendar 里面打开一个 Todoist 同步过来的全天任务，在 Alert 中选择 Custom，就可以设置提前多少天、在几点钟提醒我

我甚至可以直接设置提前 15 天的上午 9 点提醒

而且由于这个 Event 是存在 Outlook 里面的，所以设置好的提醒也会同步到我的其他设备上

这里的提醒实际上是由 Calendar 负责的，Todoist 自己甚至都不需要知道我设置了这个提醒

### 甚至可以让 ChatGPT 来设置提醒

既然 Todoist 和 Outlook Calendar 在 ChatGPT 里面都有连接器，那么能不能直接让 GPT 通过 Outlook 来给 Todoist 的任务设置提醒呢

于是我让 GPT 找了一个周末的任务，然后通过 Outlook Calendar 的 API 修改了这个 Event 的提醒时间

Microsoft Graph 中有两个与 Event 提醒相关的属性：

- `isReminderOn`
- `reminderMinutesBeforeStart`

前者用于控制是否启用提醒，后者用于设置提前多少分钟提醒

不过这里还出了个小插曲，GPT 第一次计算的时候把 All-day Event 的 UTC 零点直接转换成了北京时间，导致最后设置出来的提醒时间差了整整 8 个小时

于是让 GPT 重新按照本地日历的零点计算了一次

对于一个 12 月 12 日的全天任务，如果我想在 12 月 9 日的 15:40 收到提醒，那么需要提前的时间就是：

```
2 × 24 × 60 + 8 × 60 + 20 = 3380 min
```

写入成功之后，等到了 15:40

Mac 和 iPhone 同时弹出了通知……嗯，没有绷住的义务

甚至这个 Event 的描述里面本身就有一个指向 Todoist 对应 Task 的链接，所以收到提醒之后也可以直接跳回 Todoist 去处理任务

这下好了，连通过 AI 设置自定义提醒的功能都有了

## 后记

本来是因为 Microsoft To Do 要停运了，想找一个能够平替 Microsoft To Do 的软件

后来发现 Todoist 很好用，但是太贵了，于是又开始找 Todoist 的平替

最后发现 Todoist 免费版加上 Outlook Calendar，基本上就已经能够满足我目前的所有需求了

折腾了一大圈，最后找出来的 Todoist Pro 平替居然是 Todoist 自己

当然，这些方法主要还是针对我自己的使用场景，Todoist Pro 的一些其他功能，比如更多的 Project、Filter 和独立 Deadline，依旧需要付费。如果之后真的有需求的话我可能还是会考虑开通会员

不过至少目前，我的这 420 块钱算是保住了