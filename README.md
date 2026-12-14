# Circles

**See how you and your friends and family are doing, one day at a time.**
Circles puts everyone's daily steps, active minutes, calories and sleep on one friendly leaderboard, so you can compare, cheer each other on, and see who's on top.

**Open it here: https://dhvanilsharma49.github.io/circles/** (works on any phone or computer, nothing to install)

Only **daily totals** are shared: never heart rate, never sleep stages, never anything minute by minute. You choose what each circle sees, and you can leave whenever you like. Read the [privacy policy](https://dhvanilsharma49.github.io/circles/privacy.html).

> The screenshots below use made-up friends, so you can see how everything looks.

---

## 1. Create your account

Open the link and tap **Create an account**. Pick:

- **Your name**: what your friends will see on the leaderboard.
- **A username** (letters, numbers, `.` or `_`) and **a password** (8 or more characters).

There is no email to confirm. Next time, just sign in with your username and password.

<p align="center"><img src="docs/img/01-sign-up.png" width="280" alt="The create account screen"></p>

---

## 2. Start a circle, or join one

After signing up you land on the start screen.

- **Create a circle**: name it (for example *Gym Crew* or *Family*) and tap **Create**.
- **Join with an invite**: paste the invite link or code a friend sent you and tap **Join**.

You can be in more than one circle, such as one for friends and one for family.

<p align="center"><img src="docs/img/02-start.png" width="280" alt="Create a circle or join with an invite"></p>

### Joining from an invite link

If a friend sent you a link, you don't need to paste anything. Open it, create your account, and you're taken straight into their circle. The invite is remembered while you sign up.

<p align="center"><img src="docs/img/03-invite.png" width="280" alt="Signing up from an invite link"></p>

---

## 3. Invite your friends and family

Open the **Circle** tab. At the top is your circle's **invite link**.

- Tap **Copy** to copy it, or **Share…** to send it by message, WhatsApp, email or any app on your phone.
- Anyone with the link can join, so share it with people you trust.
- The **Members** list shows who is in the circle and how much each person shares.

<p align="center"><img src="docs/img/04-circle.png" width="280" alt="The Circle tab with the invite link, members and sharing switches"></p>

---

## 4. Connect your data

Circles gets your numbers on its own. There's nothing to type in each day.

1. Open the **Circle** tab and scroll to **Connect your data**.
2. Tap **Connect Google Health** and sign in with your Google account.
3. Approve the two read-only permissions: **activity and fitness**, and **sleep**.
4. You're sent back to Circles and your recent days start appearing within a minute or two. After that it updates by itself every 15 minutes or so.

**Good to know**

- **"Google hasn't verified this app."** You'll see this warning the first time. It's expected, because Circles is a small private app that hasn't been through Google's review. To carry on:
  1. Tap **Advanced**. It's the small link at the bottom left, under the warning.
  2. Tap **Go to … (unsafe)**. Google adds the "unsafe" label to every unverified app.
  3. Tick the two read-only permissions and tap **Continue**.

  You only do this once. Circles only asks to *read* steps, active minutes, calories and sleep. It never asks for heart rate, and you stay connected afterwards without signing in again.
- **Fitbit and Pixel Watch** users connect directly.
- **Apple Watch or iPhone?** Apple Health data lives on your phone, so Circles can't read it directly. Send it to the Google Health app first, then connect Google Health here. ([Google's guide](https://support.google.com/googlehealth/answer/17037331))
  1. You need an iPhone on iOS 16.4 or newer, and the Google Health app signed in with an adult Google account.
  2. In the Google Health app, tap **Connections**, then **Apps and services**, then **Apple Health**, then **Get started**.
  3. Tap **Agree**, then **Turn All Categories On** (or at least steps, active calories and sleep) and tap **Allow**.
  4. Check that your steps show up in the Google Health app, then connect Google Health in Circles.

  Google Health reads about the last three months of Apple Health history. Active minutes may not come across from Apple Health, so that factor can stay empty for you. Circles skips any factor you have no data for. If you reinstall the Google Health app, connect Apple Health again.
- Tap **Sync now** any time to refresh straight away, or **Disconnect** to stop. Disconnecting also revokes Circles' access at Google.

---

## 5. Compare with your friends: the Board

The **Board** tab is the heart of Circles. It ranks everyone in your circle.

<table>
<tr>
<td width="50%"><img src="docs/img/05-board-week.png" alt="The weekly board"></td>
<td width="50%"><img src="docs/img/06-board-steps.png" alt="Monthly leaderboard by steps"></td>
</tr>
</table>

- **Day · Week · Month · All time**: pick the period at the top. Use the **‹ ›** arrows (or swipe left and right) to look at earlier days, weeks and months. Weeks run Monday to Sunday.
- **Metric chips**: rank by **Overall**, **Steps**, **Active min**, **Calories**, **Sleep** or **Streak**. Everyone is on one board and the order changes right in front of you.
- **% of goal | Actual**: *% of goal* is the fair view, because it compares everyone against their own goal. *Actual* ranks the raw numbers, such as who walked the most steps.
- **Your standing**: your rank, your score, how you moved since last period (▲ up, ▼ down) and how far you are from the person above you.
- **Podium and leaderboard**: the top three in rings, then everyone with a progress bar. You're highlighted in blue.
- **Highlights**: who walked the most, who slept best, who improved most since last period, and who has the longest streak.

---

## 6. Factors: who's best at what

The **Factors** tab shows the top three in every category on one screen: steps, active minutes, calories, sleep and streaks. Tap any card for that category's full leaderboard.

It also lists **records** for your circle: the longest streak, the most steps in a day, the best night's sleep and the best week.

<p align="center"><img src="docs/img/07-factors.png" width="280" alt="Top three in every category, plus records"></p>

---

## 7. See anyone's profile

Tap a name on the board to open their profile: a ring for their overall score, tiles for each factor with their rank in the circle, and a **14-day chart** against the circle's average. Tap yourself (the circle in the top right) to see your own.

<p align="center"><img src="docs/img/08-member.png" width="280" alt="A member profile with a 14 day chart"></p>

---

## How scoring works

Fair doesn't mean identical, so Circles compares each person with **their own goals**.

- Every day, each thing you share (steps, active minutes, calories, sleep) is turned into a percentage of **your** goal, capped at 100%.
- Your **daily score** is the average of those percentages.
- A day with **75% or more** counts as a **hit day**. A **streak** is hit days in a row.
- Weekly, monthly and all-time scores are the average of the days that have data. **A day with no data is simply skipped**, never counted as zero, so a missed sync doesn't hurt anyone.

Starting goals are 10,000 steps, 45 active minutes, 600 active calories and 8 hours of sleep. **Change yours** in the Circle tab under **Your goals**.

---

## You're in control of what's shared

On the **Circle** tab, **What you share** has a switch for each of steps, active minutes, calories and sleep. Turn one off and it disappears from the circle straight away, and your overall score is then based only on what you still share. (You need to share at least one thing to stay in a circle.)

- **Leave a circle** any time with **Leave circle** at the bottom of the Circle tab. Your numbers disappear from its board. You can rejoin later with an invite link.
- **More circles**: under **Account**, use **New or join another circle**, and the **Switch circle** menu to move between them.
- **Never shared**: heart rate, heart-rate variability and sleep stages.
- **Delete your account and data**: see the [privacy policy](https://dhvanilsharma49.github.io/circles/privacy.html) for how to ask.

---

## Tips

- **Light or dark**: the half-moon button at the top switches the theme.
- **On your phone**: open the link in your browser, then use **Share → Add to Home Screen** to keep it one tap away.
- **Moving around**: swipe left or right on the board to change days, or use the arrow keys on a computer.
- **Nothing showing up yet?** After connecting Google Health, give it a couple of minutes. Open the Circle tab and tap **Sync now**.

---

*Developers: see [docs/DEVELOPING.md](docs/DEVELOPING.md).*
