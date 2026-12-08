# Expansion Builder: User Guide

This guide covers installing the app, connecting it to your MPC over Wi-Fi, building a kit, and getting
the finished expansion onto your MPC.

- [1. Install](#1-install)
- [2. Set up your MPC for Wi-Fi sending](#2-set-up-your-mpc-for-wi-fi-sending-optional)
- [3. A quick tour](#3-a-quick-tour)
- [4. Build your first kit](#4-build-your-first-kit)
- [5. MPCe pads (4 sounds per pad)](#5-mpce-pads-4-sounds-per-pad)
- [6. Shape the sound](#6-shape-the-sound)
- [7. Colours and mute groups](#7-colours-and-mute-groups)
- [8. Try it with the test sequencer](#8-try-it-with-the-test-sequencer)
- [9. Let the Expansion Automatron build pads for you](#9-let-the-expansion-automatron-build-pads-for-you)
- [10. Name it, add cover art, and save](#10-name-it-add-cover-art-and-save)
- [11. Get it onto your MPC](#11-get-it-onto-your-mpc)
- [12. MPC Bridge: copy songs from your MPC to your Mac](#12-mpc-bridge-copy-songs-from-your-mpc-to-your-mac)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Troubleshooting](#troubleshooting)

---

## 1. Install

1. Download **Expansion-Builder-mac.zip** from the [Releases page](../../releases/latest).
2. Unzip it and drag **Expansion Builder** into your Applications folder.
3. Open it. The app isn't notarized by Apple, so macOS blocks it the first time:
   - Click **Done** on the warning.
   - Open **System Settings → Privacy & Security**, scroll down, and click **Open Anyway** next to Expansion Builder.
   - Enter your password. From now on it opens normally.
4. If macOS asks whether Expansion Builder may access your Documents or Desktop folder, click **Allow**.
   The app needs this to read your samples.

You need macOS 13.4 or later. Apple Silicon and Intel Macs are both supported.

---

## 2. Set up your MPC for Wi-Fi sending (optional)

You can skip this section and copy expansions over with a USB stick instead (see [section 10](#10-get-it-onto-your-mpc)).
Wi-Fi sending is much quicker, though: one click and the expansion is on your MPC.

You need two things from the MPC: **developer mode switched on** and the MPC's **IP address**.
There's **no password to look up**: the MPC accepts the connection without one.

### Switch on developer mode

Developer mode turns on the MPC's SSH server, which the app uses to copy files across.

1. On the MPC, go to **Preferences → Info**.
2. Tap the **version** value **3 times**, then the **serial number** value **2 times**, then the
   **firmware version** value **once**.
3. Developer mode is now on. (On MPC OS 3.10 the setting is called **Developer Panel**. It turns on
   the MPC's SSH server, which is what the app connects to.)

> 🔒 **Safety:** developer mode lets anyone on the same network get full access to the MPC, with no
> password. Only use it on your own home network, and **switch it off** when you take the MPC anywhere
> else (gigs, studios, public Wi-Fi).

### Find the MPC's IP address

1. Connect the MPC to the **same Wi-Fi network as your Mac**: **Preferences → Wi-Fi**.
2. The same screen shows the MPC's **IP address**, which looks like `192.168.1.50`. Write it down.

Your router can give the MPC a new address after a restart. If sending stops working, check this number
again first.

### Enter it in the app

At the bottom of the left-hand **Export** panel, under **MPC over Wi-Fi**:

| Field | What to enter |
|---|---|
| **MPC address** | The IP address, e.g. `192.168.1.50` |
| **Drive** | `nvme` for the MPC's internal drive. For an SD card or USB drive, type its name as the MPC shows it. |
| **SSH password** | Leave it **blank** |

The app remembers these settings, so you only enter them once.

### Check the connection light

The header at the top of the window shows whether the app can reach your MPC:

- 🟢 **Connected to MPC …** — all set. It shows your MPC's model name.
- 🔴 **No Wi-Fi MPC connection** with a **Connect** button — click Connect to try again. If there's no address yet,
  or the MPC still can't be reached, MPC Bridge opens so you can enter or fix the IP address.

The light checks again every 30 seconds and whenever you switch back to the app.

---

## 3. A quick tour

The window is split into columns. Drag the thin gutters between them to resize, and click **‹ / ›** to fold
any panel down to a thin strip (click the strip to bring it back). To change the order, **drag a panel by its
header** (or a folded strip) left or right. The app remembers the order, widths and folds.

| Column | What it's for |
|---|---|
| **1 · Expansion / 5 · Export** (left) | Expansion name, author, description, cover art, and the Export / Send buttons |
| **2 · Kits** | Kit tabs, the kit name, 8 banks (A to H) of 16 pads |
| **3 · Pad details** | Everything about the selected pad: samples, layers, articulation, sound, colour, mute group |
| **4 · Expansion Samples** (folded by default) | The sounds you've added to this project |
| **Sample Library** (left) | Your whole samples folder, sorted into categories automatically |
| **Test sequencer** (bottom) | A small pattern editor for hearing your kit; it isn't exported |

The small readout in the header shows the pitch of the last sound you played (for example, `D1 −13 ct`),
which is handy for tuning kicks and 808s.

---

## 4. Build your first kit

### Add sounds

Use whichever way is quickest for you:

- **Drag from Finder** onto a pad. Drop a **folder** to fill pads in order.
- **Use the Sample Library** (the panel on the left). The first time, click **Folder…** to choose your
  samples folder (it defaults to `~/Documents/Samples`). Sounds are sorted into Kicks, Snares, Hi-Hats,
  Loops and so on, from their file and folder names. Drum-machine and multi-mic shorthand is understood too
  (`CP`, `RS`, `HHO`, `CNA`, `SPLSH`, `gmsnr`, `ac2bsdrm`…), so far fewer sounds land in *Other Drums*. Click a sound to hear it, then **drag it onto a pad**, or press **Enter**
  (or double-click) to put it on the selected pad. The arrow keys move through the list.
- **Use Expansion Samples.** Drop sounds into it, then drag them onto pads. **Fill empty pads** puts every
  unused sound onto the empty pads, starting from the current bank.

### Work with pads

- **Click a pad** to play it and show its details.
- Play pads from your computer keyboard: **1 2 3 4 / Q W E R / A S D F / Z X C V**, laid out like the MPC's
  4×4 grid.
- **Drag a pad onto another** to swap them.
- Switch banks with the **A–H** buttons under the pads, or the **← →** arrow keys.
- Set how hard keyboard and mouse hits play with the **VEL** slider next to the kit name.

### More kits

Click **+ Kit** to add another kit. Each kit becomes its own drum track in the expansion. Click the kit
name in the green display to rename it.

---

## 5. MPCe pads (4 sounds per pad)

The MPC Live III's pads detect *where* you hit them. On an **MPCe pad** each of the 4 corners
(top-left, top-right, bottom-left, bottom-right) can play its own sound, so one bank gives you 64 sounds.

- New pads start in MPCe mode. **Option-click** a pad, press **M**, or use the switch at the top of the
  pad details to turn MPCe mode on or off.
- The **first** sound you drop on an empty MPCe pad is copied to all 4 corners. Drop more sounds on
  individual corners to replace them one at a time.
- Click a corner on the pad (or in the **Quadrant** box in pad details) to select and edit it.
- Each corner has a **LO** and a **HI** velocity layer: soft hits play LO and hard hits play HI.
- **XY mode:**
  - **Snap to quadrant** — each corner plays its own sound.
  - **Morph (blend)** — the four sounds blend depending on where your finger is.
- **Copy quadrant to all 4** copies the current corner's settings to the other three.

If you're building for MPCs without MPCe pads, switch MPCe off. Normal pads get up to 8 velocity layers.

---

## 6. Shape the sound

In the pad details for the selected pad (or corner):

- **Trigger:** **One Shot** plays the whole sample; **Note On** stops when you let go.
- **Mono** stops the previous hit when the pad is struck again.
- **Articulation** is one of 196 of the MPC's own flams, drags, rolls, buzzes and note repeats.
  Step through them with **‹ ›** or the **, .** keys, or click **Cycle all** to hear each one in turn.
- **Sound** has Level, Pan, Tune, Fine and Reverse for the selected layer.
- **The waveform** sets the start point. Click or drag to set it, **Shift**-drag for fine moves,
  scroll to zoom, and double-click to see the whole sample. This is great for trimming the silence
  off the front of a sample.
- **Zero crossing** (above the waveform's zoom buttons) does that trim for you: it finds where the sound comes
  in and snaps the start to the last zero crossing just before it, accurate to the sample, so there's no click.
  It zooms in so you can see where it landed. Undo (⌘Z) puts the old start back.

Click any slider's number to type an exact value. **Option-click** or double-click a slider to reset it.
**⌘Z** undoes and **⇧⌘Z** redoes.

---

## 7. Colours and mute groups

**Pad colour.** Choose a colour in pad details. **Apply to bank** colours every used pad in the bank.
The colours carry over to the MPC.

**Mute group.** Pads in the same mute group cut each other off, the classic example being an open hi-hat
silenced by a closed one. Set a pad's group in pad details, or let the app do it for you:

**Mute groups by colour** (the button above the kit name) goes through every pad from A01 to H16. The
first pad of each colour starts a new group (1, 2, 3, and so on), and every other pad of that colour,
in any bank, joins it. So:

1. Colour all your hi-hats yellow and all your 808s green.
2. Click **Mute groups by colour**.
3. Hi-hats choke each other, and so do 808s.

Pads left on the automatic colour are set to no mute group. Each pad shows its group next to its name
(e.g. `A01 MG1`).

---

## 8. Try it with the test sequencer

The bar at the bottom of the window is a small step sequencer for hearing your kit. Nothing in it is exported.

- Every pad (or MPCe corner) with a sound gets its own row.
- **Click a step** to add a note. **Drag sideways** to change its length, **drag up or down** to change
  its velocity, and click it again to remove it.
- **Space** plays and stops. Set the tempo in **BPM**.
- **M** and **S** on each row mute and solo it. Mute groups work here like they do on the MPC.
- **Drag the bar on its top edge** to make the sequencer taller or shorter (double-click the bar to reset it).
  Click **▾** or the header to fold it away. The app remembers both.

---

## 9. Let the Expansion Automatron build pads for you

The **Expansion Automatron** panel gives each pad a recipe instead of a sample. A recipe has **Rules**
(which sounds in your Sample Library the pad may use), **Actions** (what to do once the sound is on the pad)
and **Pad** settings. **Build** picks a random sound that fits and sets the pad up. Your Sample Library needs to be
loaded, because that's where the Automatron searches.

**The quickest start:** click a pad, open **★ Start from a preset…** and pick one, such as *Kick in key*,
*MPCe kick: plain, flam, drag, roll*, *Closed hat + note repeats* / *Open hat* (they choke each other),
*808 in key*, *Four different claps* or *Filtered texture*. Then change whatever you like and press **Build**.

Above the rules, a purple box describes the recipe in plain English ("A01 will find a sound for all four corners
that is Kicks, and pitched D or Db… 1. start at the zero crossing 2. BR: Flam…"), so you can check it at a glance.

### Target pitch

**Target pitch** (top right of the panel) is the note the kit is built around. Set it and every *Tune to note*
action on every pad tunes to that note, and every *Pitch* rule aims at it with the same range: set B, and "within
±1 st" means Bb, B or C. Then **Build kit** again to hear it. Presets and loaded bank rules aim at the target pitch
too, and a new Pitch rule or Tune to note starts on it. Use *Transpose* actions for corners that should sit above
or below it. Once a target pitch is set, every note menu and the purple summary show where each note sits against
it (for example *E · 4th of B*), so you can see at a glance which pads are on the root, the 5th and so on.

### Rules: how to find a sample

Use **+ Add rule…** to add a rule group. A sound has to match **every** group, and **any one** rule inside a
group (**+ or** adds another option to a group). For example:

- Drum type **is** Kicks
- **and** Pitch **is** D, **or** Pitch **is** Db
- **and** Folder **contains** Kicks, **or** Folder **is named** Vintage Kits

| Rule | Matches |
| --- | --- |
| **Drum type** | the Sample Library's category (Kicks, Snares, Hi-Hats Open, 808s & Sub, Loops, Instruments…) |
| **Pitch** | the note, any octave: *is*, *is not*, *within ±1 / ±2 semitones of*, or *any clear pitch* (skips hats and noise) |
| **Folder** | any folder on the path: *contains*, *is named*, *doesn't contain* (it suggests your folder names) |
| **File name** | *contains*, *starts with*, *doesn't contain* |
| **Pack** | a pack from the Sample Library's list |
| **File type** | WAV, AIFF, MP3, FLAC… |
| **Length** | shorter or longer than so many seconds |
| **Hits** | how many separate hits (transients) it has: *at least 6* keeps one-shots out of a loop or break pad |

The panel shows how many sounds pass. Pitch, length and hits are checked by listening to candidates while
building, so those builds take a few seconds. Press **Esc** to stop one. Empty text rules are ignored.
**♪ Audition a match** finds a sound and plays it without building anything. Hover over a rule for a tip.

### Actions: what to do once it's on the pad

**+ Add action…** lists every setting from Pad details, in groups. Actions run top to bottom (use ↑ ↓ to
reorder them), so *Tune to note D* followed by *Transpose −12* drops the sound an octave below the D.

| Group | Actions |
| --- | --- |
| Start & direction | **Snap start to zero crossing**, **Start point** (ms), **Direction** (forward / reverse), **Chop at transients** (for loops and breaks: each corner starts on a different hit, snapped to a zero crossing; pick the strongest hits, the first hits or random hits; corner 1 always gets the earliest one) |
| Pitch | **Tune to note** (measures the pitch and tunes to the nearest copy of that note, never more than 6 semitones, using Tune for whole semitones and Fine for the rest; *If the pitch is unclear*: tune anyway or leave it), **Transpose**, **Transpose by one of…** (e.g. `-5, 5, -2, 2`: a random one per corner, every build), **Fine tune** |
| Level, pan & velocity | **Level**, **Pan**, **Velocity range** |
| Articulation | **Articulation** (one articulation, 🎲 Random (any), or 🎲 Random from a group like Rolls or Note Repeats; **Chance** below 100% leaves some corners as a plain hit, so a pad gets anywhere from none to all of them), **Articulation speed** (×½ / ×1 / ×2 and fine), **Articulation dynamics & stereo** |
| Amp envelope | **Amp envelope**: AD or AHDSR, decay from Start or End, attack, hold, decay, sustain, release |
| Filter | **Filter** (type, cutoff, resonance) and **Filter envelope** (amount, shape, attack, decay, sustain, release) |
| MPCe expression | **Pad X / Y expression** (X → cutoff, Y → resonance) |

On MPCe pads, actions that work per corner show a small **corner picker** laid out like the pad
(3 4 on top, 1 2 below). Click **All**, or click one or more corners. The amp envelope, filter and expression
cover the whole pad. A random articulation picks again for every corner and every build.

**Smart defaults:** a new *Pitch* rule picks up the note from a *Tune to note* action (and the other way round).
Each new *Articulation* action targets the next corner that doesn't have one yet. Hints under the rules point out
things like a filter envelope with no filter, or Release on a One Shot pad.

### Pad settings

Colour, MPCe on or off, One Shot or Note On, Mono, mute group and XY mode (snap or morph). For MPCe pads,
**Samples** puts the same sound on all 4 corners or finds a different one for each corner.

### Building

**Build** builds the selected pad(s), **Build bank** builds every recipe in the bank, and **Build kit** builds all
8 banks. The sounds land on the same pads in the kit, ready to edit like any other pad, and **⌘Z** undoes a build.
Within a kit, a build won't reuse a sound that's already on another pad. **🎲 Re-roll** rebuilds one pad with a
different sound; the **🎲** in the corner of each recipe pad does the same without selecting it first. Rolls pick
a random pack first and then a random sound in it, so big packs don't dominate, and a pad's last rolls are skipped
so you keep hearing new sounds. Building over a pad that already has sounds just replaces them (⌘Z brings them
back). Recipes are saved with the project.

### The four-bank template

`tools/make_automatron_template.mjs` writes a blank project with recipes for a four-bank kit, around one target pitch:

| Bank | Pads |
| --- | --- |
| **A · The Basics** | Kicks A01 A02 A05 (red, mute group 1). Snares A03 A07 and clap A06 (yellow, random articulations on corners 2–4). Closed hats A04 A08 A12, open hats A09–A11 (blue, mute group 2). Cymbals A13–A16 (pink, mute group 3). Each one: within ±1 st of its note, zero crossing, tuned to the note, corner 1 a plain hit |
| **B · Percussion Flavor** | Toms, rims, percussion, shakers, snap, other drums. Corner 1 tuned to the note, 2 at +3 or +5, 4 at +7, 3 at −5 / +5 / −2 / +2. Each other corner has a 50% chance of a random articulation |
| **C · Chopped Loops** | Drum, top and percussion loops (at least 6 hits, under 20 s) chopped at their strongest hits, decay 35, tuned when they have a clear pitch, 0–3 articulations |
| **D · Chopped Breaks** | The same, with breaks (D01–D12) and fills (D13–D16): anything filed or named as a break or fill, as long as the library also lists it as a loop |

```sh
node tools/make_automatron_template.mjs ~/Documents/"Automatron Template.ebproj" Gb
```

### Copy and paste

**Copy** copies the whole recipe: rules, actions and pad settings. **⇧-click** more pads to select them,
then **Paste** (or **⌘V**) pastes onto all of them. Presets also go to every selected pad. **Paste rules** (⌘⌥V)
and **Paste actions** (⌘⇧V) paste only that part. Drag a recipe pad onto another to swap them, or **⌥-drag** to copy.

### Load bank rules from another project

**Load bank rules…** copies one bank of recipes from another project into this kit. Pick the bank to fill
(**Into**), choose a project (`.ebproj` folder or its `project.json`), pick the kit if it has several, pick the bank to
take (**From bank**; banks with recipes have a dot), then **Load**. All 16 slots of the target bank are replaced
(empty slots in the source clear them). If both projects have a target pitch, the notes are moved to this kit's.
⌘Z undoes it. Built pads aren't touched until you build again.

---

## 10. Name it, add cover art, and save

In the **Expansion** panel on the left:

- **Cover art:** drop a square image on the box (or click it to choose one).
- **Expansion name** (required), **Author**, and **Description**.
- **Advanced → Version** is just a label. You don't need to change it when you update an expansion.

**Save** your work with **Save** at the top right. A project is an `.ebproj` folder that keeps copies of
all its samples, so it still works if you move or delete the originals. Use **Open…** to come back to it later.
**Save** writes over the project you opened. To keep the original, use **Save As…** (⇧⌘S) and pick a new name.

---

## 11. Get it onto your MPC

### Option A: Send to MPC (Wi-Fi)

1. Make sure developer mode is on and the Wi-Fi fields are filled in (see [section 2](#2-set-up-your-mpc-for-wi-fi-sending-optional)).
2. Click **📡 Send to MPC**.
3. On the MPC, open **Browse → Expansions**. Your expansion is there.

Sending again with the **same expansion name** replaces the copy on the MPC. If you rename the expansion,
you'll end up with two. Delete the old one from the **Expansions** tab in MPC Bridge ([section 11](#12-mpc-bridge-copy-songs-from-your-mpc-to-your-mac)).

### Option B: Export and copy by USB

1. Click **⬇ Export expansion** and choose a folder. The app makes the expansion folder and shows it in Finder.
2. Copy that folder into an **Expansions** folder at the top level of a USB stick or SD card (create the folder if it doesn't exist).
3. Plug the drive into the MPC and look in **Browse → Expansions**.

Export options:
- **Render kit preview audio** makes the short demo you hear when browsing kits on the MPC.
- **Also make a .zip** is handy for sharing the expansion.

---

## 12. MPC Bridge: copy songs from your MPC to your Mac

**📡 MPC Bridge** (top right, next to the connection light) works the other way round from Send to MPC: it copies
things **from** your MPC to your Mac over Wi-Fi. It needs the same setup as [section 2](#2-set-up-your-mpc-for-wi-fi-sending-optional).

1. **Save** your song on the MPC. MPC Bridge copies the last saved version.
2. Click **📡 MPC Bridge**. It looks on all the MPC's drives (internal, SD card, USB) and lists what it finds:
   - **Projects** — your saved songs, newest first, with date and size. Each one is copied *complete*: the
     `.xpj` file plus its `_[ProjectData]` folder with all the samples, ready to open in the MPC desktop software
     or to copy back to an MPC later.
   - **Audio** — the newest WAV files on the MPC. Export a mixdown or stems on the MPC first, then press **⟳** and
     they appear here.
3. Tick what you want (or **Select all**).
4. **Save to:** click **Choose…** to pick a folder on your Mac. The app remembers it.
5. Click **⬇ Grab**. If something with the same name is already in that folder, you're asked before it's replaced.
   With **Show in Finder when done** ticked, the folder opens when it's finished.

Expansions, plugins, Splice downloads and the MPC's temporary recordings are left out of the lists.

It's also an easy way to back up all your projects: Select all, then Grab.

### Deleting expansions from the MPC

The **Expansions** tab lists every expansion installed on the MPC, with its maker and size. Tick the ones you
want to remove and click **🗑 Delete from MPC**. You're asked to confirm, and it can't be undone.

- Akai's own factory expansions are shown with a 🔒 and can't be deleted from here.
- The MPC may keep showing a deleted expansion in its browser until you restart it.

---

## Keyboard shortcuts

| Key | Action |
|---|---|
| 1–4, Q–R, A–F, Z–V | Play pads (4×4, like the MPC) |
| ← → | Previous / next bank |
| M | Toggle MPCe on the selected pad |
| , . | Previous / next articulation |
| Space | Play / stop the test sequencer |
| Esc | Stop all sound |
| ⌘Z / ⇧⌘Z | Undo / redo |
| ⌘S / ⇧⌘S | Save / Save As… |
| ⌘C / ⌘V | Copy / paste Automatron recipes (⌘⌥V rules only, ⌘⇧V actions only) |
| Option-click pad | Toggle MPCe |

---

## Troubleshooting

**The header says "No Wi-Fi MPC connection"** — or **"Send to MPC failed"**
- Check that the MPC is on, connected to Wi-Fi, and on the **same network** as your Mac.
- Check the IP address again (Preferences → Wi-Fi on the MPC). It can change after a restart.
- Check that developer mode is still on.

**"No drive mounted at … on the MPC"**
The **Drive** field doesn't match a drive on the MPC. Use `nvme` for the internal drive, or the exact name
of the SD card or USB drive.

**The expansion doesn't appear on the MPC**
Leave **Browse → Expansions** and open it again. If it still isn't there, restart the MPC.

**macOS keeps asking for folder access**
Click **Allow**. If you want it never to ask, add Expansion Builder under System Settings →
Privacy & Security → **Full Disk Access**.

**Sound stops playing** (after the Mac sleeps, the output device changes, or another app grabs the audio)
The app now notices and restarts its audio by itself within half a second. Click a pad again. If it is
still silent, check the Mac's output device in System Settings → Sound.

**The Sample Library is empty or out of date**
Click **Folder…** to point it at your samples folder, or **⟳** to rescan after adding new sounds.

---

*Expansion Builder is an independent, fan-made tool, not affiliated with or endorsed by Akai Professional or inMusic.*
