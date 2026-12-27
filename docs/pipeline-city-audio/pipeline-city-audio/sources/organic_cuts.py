"""What each recorded cue is made of (gen_organic.py renders it). A take is a list of layers (clip id, from s, to s, options); the options are
those of `gen_organic.layer`. The clips and their authors: organic_clips.json. Times were picked on spectrograms and onset lists, not by ear."""
P = "a part's motion (contacts.ts): "
CUES = {
 "install": dict(level="sfx.soft", trigger="note kind 'install' '... installed in <slot>' / board / case / placed next to the monitor: a hand takes the part; it lands later (contacts)", takes=[
  [(155540, 0.195, 0.42)], [(155540, 0.545, 0.80)], [(155540, 1.86, 2.03, dict(lp=7500))], [(265020, 4.09, 4.36, dict(lp=7000))]]),
 "uninstall": dict(level="sfx.soft", trigger="note kind 'install' '... removed' / 'came off': a hand takes hold of the part", takes=[
  [(155540, 2.195, 2.42)], [(155540, 1.07, 1.36)], [(265020, 6.80, 7.02, dict(lp=7000))]]),
 "latch_open": dict(level="sfx.minor", trigger=P + "RAM latches, a push latch or a push pin come undone; the Mid Tower's side panel is let go of", takes=[
  [(504146, 0.198, 0.44)], [(577508, 5.755, 5.90)], [(577508, 11.655, 11.80)], [(56243, 0.0, 0.065, dict(lp=9000))]]),
 "latch_shut": dict(level="sfx.minor", trigger=P + "RAM latches or push pins are home", takes=[
  [(504146, 2.60, 2.85)], [(504146, 2.93, 3.20)], [(118610, 10.535, 10.72, dict(hp=120))], [(577508, 12.74, 12.92)]]),
 "slot_in": dict(level="sfx.minor", trigger=P + "a RAM stick, an M.2 or a drive reaches the end of its slot", takes=[
  [(504658, 6.055, 6.22), (159342, 11.32, 11.60, dict(lp=13000, gain=-3))],
  [(504658, 6.735, 6.90), (159342, 14.285, 14.62, dict(lp=13000, gain=-2))],
  [(504658, 7.04, 7.24), (159342, 16.44, 16.66, dict(lp=13000, gain=-2))]]),
 "slot_out": dict(level="sfx.minor", trigger=P + "a RAM stick, an M.2, a drive or a card leaves its slot", takes=[
  [(504658, 0.555, 0.72, dict(gain=-3)), (159342, 7.87, 8.12, dict(lp=13000))],
  [(504658, 1.45, 1.62, dict(gain=-3)), (159342, 5.23, 5.48, dict(lp=13000))],
  [(504658, 0.315, 0.44, dict(gain=-5)), (159342, 9.49, 9.72, dict(lp=13000))]]),
 "card_in": dict(level="sfx.standard", trigger=P + "a graphics, neural or network card goes home in its PCIe slot and the slot's latch snaps", takes=[
  [(322320, 2.55, 3.00)],
  [(159342, 11.32, 11.72, dict(lp=13000, rate=0.85)), (504146, 2.93, 3.18, dict(at=0.09, gain=-4))],
  [(322320, 0.36, 0.56), (56244, 0.205, 0.42, dict(at=0.10, gain=-2))]]),
 "cpu_set": dict(level="sfx.minor", trigger=P + "a processor is set down in its socket", takes=[
  [(434005, 11.065, 11.20, dict(hp=150))], [(434005, 16.73, 16.87, dict(hp=150))], [(434005, 1.42, 1.54, dict(hp=150))]]),
 "lever_open": dict(level="sfx.minor", trigger=P + "the processor socket's lever is lifted off its hook", takes=[
  [(118610, 10.075, 10.20, dict(hp=150))], [(118610, 13.485, 13.62, dict(hp=150))], [(56246, 0.0, 0.27, dict(hp=150))]]),
 "lever_shut": dict(level="sfx.minor", trigger=P + "the processor socket's lever goes down under its hook", takes=[
  [(118610, 11.395, 11.62, dict(hp=120))], [(118610, 14.41, 14.85, dict(hp=120))], [(56244, 0.205, 0.50, dict(hp=120))]]),
 "part_set": dict(level="sfx.minor", trigger=P + "a fan, a small heatsink or the monitor is set down; a router in Build my PC", takes=[
  [(123011, 2.445, 2.80)], [(123011, 4.645, 4.95)], [(552444, 0.312, 0.62, dict(hp=110))], [(513809, 0.645, 0.86)]]),
 "part_lift": dict(level="sfx.soft", trigger=P + "a fan, a processor, a board or a small heatsink is lifted off; a router in Build my PC", takes=[
  [(123011, 0.085, 0.36)], [(123011, 1.31, 1.48)], [(123011, 3.455, 3.72)]]),
 "screw_in": dict(level="sfx.minor", trigger=P + "screws or thumbscrews go in (also the Mini's side panel)", takes=[
  [(353245, 2.87, 3.38, dict(lp=10000))], [(353245, 8.545, 9.08, dict(lp=10000))], [(353245, 4.035, 4.62, dict(lp=10000))]]),
 "screw_out": dict(level="sfx.minor", trigger=P + "screws or thumbscrews come undone (also the Mini's side panel)", takes=[
  [(353245, 7.86, 8.42, dict(lp=10000))], [(353245, 11.50, 11.96, dict(lp=10000))], [(353245, 12.18, 12.66, dict(lp=10000))]]),
 "metal_set": dict(level="sfx.standard", trigger=P + "a cooler, a pump, a radiator or a power supply is set down", takes=[
  [(511657, 0.82, 1.02), (123625, 16.425, 16.72, dict(gain=-8, lp=6000))],
  [(511657, 3.59, 3.78), (123625, 24.92, 25.14, dict(gain=-7, lp=6000))],
  [(511657, 0.66, 0.81), (123625, 18.19, 18.52, dict(gain=-7, lp=6000))]]),
 "metal_lift": dict(level="sfx.soft", trigger=P + "a cooler, a pump, a radiator, a power supply or a case is lifted off", takes=[
  [(123625, 8.70, 9.24)], [(123625, 10.68, 11.06)], [(123625, 12.88, 13.36)]]),
 "board_set": dict(level="sfx.standard", trigger=P + "the motherboard is set down on its standoffs", takes=[
  [(159342, 16.44, 16.68, dict(lp=13000)), (123625, 14.35, 14.62, dict(gain=-8, hp=250, lp=6000))],
  [(123011, 2.445, 2.75, dict(rate=0.9)), (123625, 21.405, 21.68, dict(gain=-9, hp=250, lp=6000))],
  [(159342, 11.32, 11.60, dict(lp=13000)), (123625, 1.36, 1.60, dict(gain=-9, hp=250, lp=6000))]]),
 "case_set": dict(level="sfx.standard", trigger=P + "a whole computer case is set down", takes=[
  [(123627, 10.43, 10.80, dict(lp=9000)), (551578, 0.43, 0.86, dict(gain=-3, hp=45))],
  [(123627, 15.205, 15.50, dict(lp=9000)), (551578, 0.43, 0.86, dict(gain=-3, hp=45, rate=0.92))],
  [(123627, 19.10, 19.48, dict(lp=9000)), (551578, 0.17, 0.42, dict(gain=-3, hp=45))]]),
 "drive_in": dict(level="sfx.minor", trigger=P + "a drive's tray is pushed home in its bay", takes=[
  [(511653, 21.52, 21.78)], [(511653, 23.66, 24.10)], [(511653, 14.045, 14.56)]]),
 "drive_out": dict(level="sfx.minor", trigger=P + "a drive's tray is pulled out of its bay", takes=[
  [(511653, 8.775, 9.02)], [(511653, 16.875, 17.12)], [(511653, 24.495, 24.80)]]),
 "panel_open": dict(level="sfx.standard", trigger="the steel side panel comes off the case (contacts.ts), or a power supply's shroud cover", takes=[
  [(59810, 0.005, 0.46)], [(123627, 5.16, 5.66)], [(123627, 7.145, 7.52)]]),
 "panel_shut": dict(level="sfx.standard", trigger="the steel side panel meets the case, or a power supply's shroud cover goes home", takes=[
  [(123625, 3.885, 4.30), (59810, 0.17, 0.40, dict(gain=-5))],
  [(123625, 6.27, 6.70), (59810, 0.0, 0.16, dict(gain=-5))],
  [(123625, 23.36, 23.80), (59810, 0.17, 0.40, dict(gain=-5, rate=1.08))]]),
 "glass_open": dict(level="sfx.minor", trigger="the glass side panel is let go of (contacts.ts)", takes=[
  [(485111, 0.022, 0.165)], [(485111, 0.022, 0.165, dict(rate=0.93)), (504146, 0.198, 0.40, dict(gain=-12))], [(485111, 0.022, 0.165, dict(rate=1.07))]]),
 "glass_shut": dict(level="sfx.standard", trigger="the glass side panel meets the case (contacts.ts)", takes=[
  [(485111, 0.165, 0.66)], [(485111, 0.165, 0.66, dict(rate=0.94))], [(485111, 0.165, 0.66, dict(rate=1.06))]]),
 "button_press": dict(level="sfx.minor", trigger="the case's power button goes in (contacts.ts), also when the machine cannot start; the monitor's clip", takes=[
  [(459243, 0.155, 0.47)], [(477511, 0.0, 0.32)], [(477512, 0.0, 0.32)], [(477684, 0.0, 0.30)]]),
 "plug_power_in": dict(level="sfx.minor", trigger="a 24-pin, CPU or PCIe plug is home (contacts.ts)", takes=[
  [(563995, 11.45, 11.74)], [(563995, 15.075, 15.36)], [(563995, 19.71, 20.06)]]),
 "plug_power_out": dict(level="sfx.minor", trigger="a 24-pin, CPU or PCIe plug is pulled free", takes=[
  [(563995, 7.22, 7.42)], [(563995, 22.515, 22.76)], [(563995, 3.78, 4.02)]]),
 "plug_small_in": dict(level="sfx.minor", trigger="a fan or a front-panel plug is on its header; a hard drive's plug; the security chip", takes=[
  [(551315, 0.585, 0.75, dict(rate=1.12))], [(551315, 1.385, 1.54, dict(rate=1.12))], [(499077, 0.475, 0.565, dict(rate=1.12))], [(155545, 0.105, 0.24)]]),
 "plug_small_out": dict(level="sfx.minor", trigger="a fan or a front-panel plug is pulled off its header; the security chip", takes=[
  [(155544, 0.155, 0.32)], [(551315, 1.20, 1.31, dict(rate=1.1))], [(159342, 6.78, 6.90, dict(lp=13000))]]),
 "plug_lan_in": dict(level="sfx.minor", trigger="the network plug clicks into its jack", takes=[
  [(551315, 0.312, 0.42, dict(gain=-9)), (118264, 4.968, 5.09, dict(at=0.055))],
  [(155544, 0.045, 0.12, dict(gain=-9)), (118264, 20.99, 21.12, dict(at=0.055))],
  [(551315, 1.20, 1.30, dict(gain=-9)), (118264, 29.13, 29.28, dict(at=0.055))]]),
 "plug_lan_out": dict(level="sfx.minor", trigger="the network plug is pulled out of its jack", takes=[
  [(426762, 0.0, 0.057)], [(118264, 7.015, 7.15), (426762, 0.0, 0.057, dict(gain=-6, at=0.04))], [(118264, 24.548, 24.72)]]),
 "plug_video_in": dict(level="sfx.minor", trigger="the video plug is home", takes=[
  [(434005, 5.463, 5.68)], [(434005, 9.57, 9.86)], [(434005, 17.67, 17.86)]]),
 "plug_video_out": dict(level="sfx.minor", trigger="the video plug is pulled out", takes=[
  [(434005, 18.25, 18.42)], [(434005, 1.97, 2.26)], [(434005, 6.67, 6.86)]]),
 "plug_mains_in": dict(level="sfx.minor", trigger="the power cord is home; the ends of a loop's hoses are over their fittings", takes=[
  [(477621, 0.272, 0.52)], [(477628, 0.15, 0.42)], [(434001, 21.95, 22.12)], [(434001, 16.74, 16.90)]]),
 "plug_mains_out": dict(level="sfx.minor", trigger="the power cord is pulled out; the ends of a loop's hoses come off their fittings", takes=[
  [(477641, 0.022, 0.42)], [(419978, 0.175, 0.42, dict(lp=10500))], [(434001, 7.70, 7.99)]]),
 "plug_drop": dict(level="sfx.soft", trigger="a plug that was let go comes to lie (contacts.ts)", takes=[
  [(434005, 14.20, 14.42)], [(434005, 7.165, 7.36)], [(123011, 1.31, 1.48, dict(rate=0.85))], [(513810, 0.405, 0.58, dict(hp=110))]]),
 "cable_run": dict(level="sfx.soft", trigger="a cable runs out of its hole or back into it (contacts.ts)", takes=[
  [(184312, 0.15, 0.95, dict(lp=7000))], [(184309, 0.60, 1.40, dict(lp=6000))], [(184309, 1.35, 2.12, dict(lp=6000))]]),
 "key_plug": dict(level="sfx.minor", trigger="a client's key is home in the USB port (contacts.ts)", takes=[
  [(499077, 0.475, 0.86)], [(551315, 0.465, 0.80)], [(434005, 17.06, 17.24)], [(434005, 15.77, 16.02)]]),
 "key_eject": dict(level="sfx.minor", trigger="a key leaves the port: KeyStage 'done' / keyActivity 'done' -> 'none', or the player pulls it (state rule)", takes=[
  [(499078, 0.225, 0.46)], [(434005, 16.455, 16.62)], [(155545, 0.105, 0.26, dict(rate=0.92))]]),
 "key_take": dict(level="sfx.soft", trigger="a hand takes a key off the heap (contacts.ts)", takes=[
  [(615424, 0.695, 0.90)], [(615424, 2.31, 2.45)], [(615424, 2.825, 3.02)]]),
 "key_lie": dict(level="sfx.soft", trigger="a key lies on the desk again, or for the first time (contacts.ts)", takes=[
  [(615424, 1.30, 1.50)], [(615424, 1.545, 1.68)], [(513807, 0.022, 0.24)], [(615424, 2.075, 2.24)]]),
 "letter_open": dict(level="sfx.soft", trigger="the flap of a client's letter opens (contacts.ts)", takes=[
  [(265020, 5.27, 5.66, dict(hp=120))], [(265020, 16.11, 16.44, dict(hp=120, lp=10000))], [(265020, 12.11, 12.42, dict(hp=120))]]),
 "letter_shut": dict(level="sfx.soft", trigger="the flap of a finished key's letter closes (contacts.ts)", takes=[
  [(265020, 0.41, 0.66, dict(hp=120))], [(265020, 7.17, 7.40, dict(hp=120))], [(265020, 16.735, 17.10, dict(hp=120))]]),
 "power_on": dict(level="sfx.standard", trigger="note kind 'power' 'powered on' (ToSim powerButton): the switch, then the fans run up into the hum", takes=[
  [(52050, 0.54, 3.30, dict(nr=0, hp=60, lp=6000, fo=1500))],
  [(52050, 0.54, 0.86, dict(nr=0, hp=60, gain=-2)), (191580, 1.95, 5.00, dict(rate=1.5, gain=-7, fo=900, nr=6, at=0.1))]]),
 "power_off": dict(level="sfx.minor", trigger="note kind 'power' 'powered off': the switch, then the fans run down", takes=[
  [(191580, 16.17, 18.60, dict(rate=1.25, nr=6, fo=1300))],
  [(477512, 0.0, 0.30, dict(rate=0.9)), (191580, 16.42, 18.60, dict(rate=1.35, gain=-9, nr=6, fo=1100, at=0.03))]]),
 "wall_on": dict(level="sfx.standard", trigger="note kind 'power' 'the power company reconnected the wall': a heavy switch", takes=[
  [(477512, 0.0, 0.36, dict(rate=0.72)), (504159, 0.036, 0.20, dict(rate=0.8, gain=-6)), (551578, 0.17, 0.42, dict(gain=-6, hp=60))]]),
 "ui_pickup": dict(level="ui.action", dir="ui", trigger="drag a part from the shelf or the board starts (Controls: 'Drag a part')", takes=[
  [(155540, 0.555, 0.68)], [(155540, 0.205, 0.33)], [(155540, 2.205, 2.34)]]),
}
RACK = "a movement of a server in its rack (rack/touches.ts): "
CUES |= {
 "rail_out": dict(level="sfx.minor", trigger=RACK + "it runs out on its rails", takes=[
  [(184309, 0.42, 1.42, dict(rate=0.72, lp=5200, fi=160, fo=520)), (123627, 1.70, 3.05, dict(gain=-9, hp=90, lp=2600, fi=220, fo=520))],
  [(184309, 1.00, 2.14, dict(rate=0.80, lp=5200, fi=160, fo=520)), (123627, 8.60, 9.40, dict(gain=-10, hp=90, lp=2400, rate=0.62, fi=220, fo=520))],
  [(184312, 0.20, 1.15, dict(rate=0.66, lp=5000, fi=160, fo=520)), (184309, 0.55, 1.50, dict(gain=-5, rate=0.68, lp=4200, fi=200, fo=520))]]),
 "rail_in": dict(level="sfx.minor", trigger=RACK + "it runs back in on its rails", takes=[
  [(184309, 0.80, 1.86, dict(rate=0.78, lp=4600, fi=220, fo=260)), (123627, 14.45, 15.10, dict(gain=-11, hp=90, lp=2400, rate=0.55, fi=220, fo=260))],
  [(184309, 0.50, 1.50, dict(rate=0.74, lp=4600, fi=220, fo=260)), (123627, 2.30, 3.15, dict(gain=-10, hp=90, lp=2400, rate=0.64, fi=220, fo=260))],
  [(184309, 1.15, 2.18, dict(rate=0.76, lp=4600, fi=220, fo=260)), (184312, 0.45, 1.30, dict(gain=-6, rate=0.64, lp=3600, fi=200, fo=260))]]),
 "rail_latch": dict(level="sfx.minor", trigger=RACK + "its rails lock at the end of their way, or are let go of there", takes=[
  [(118610, 3.72, 3.95, dict(hp=110, lp=9000, rate=0.86))], [(118610, 6.37, 6.60, dict(hp=110, lp=9000, rate=0.82))],
  [(56246, 0.0, 0.27, dict(hp=110, lp=9000, rate=0.84))]]),
 "server_home": dict(level="sfx.standard", trigger=RACK + "its ears meet the posts and its latches snap", takes=[
  [(123625, 3.885, 4.25, dict(lp=5000)), (118610, 6.37, 6.58, dict(at=0.075, gain=-5, hp=120))],
  [(123625, 18.19, 18.52, dict(lp=5000)), (56246, 0.0, 0.27, dict(at=0.06, gain=-5, hp=120))],
  [(123625, 24.92, 25.20, dict(lp=5000)), (118610, 3.74, 3.94, dict(at=0.075, gain=-5, hp=120))]]),
 "lid_off": dict(level="sfx.minor", trigger=RACK + "its lid comes up off its hooks", takes=[
  [(123627, 3.19, 3.74, dict(lp=8000, fo=300))], [(123627, 9.42, 9.98, dict(lp=8000, fo=300))], [(123627, 16.00, 16.56, dict(lp=8000, fo=300))]]),
 "lid_on": dict(level="sfx.standard", trigger=RACK + "its lid lies down on its hooks", takes=[
  [(123625, 6.27, 6.72, dict(rate=0.92, lp=9000)), (59810, 0.0, 0.16, dict(gain=-7, rate=0.9))],
  [(123625, 23.36, 23.80, dict(rate=0.90, lp=9000)), (59810, 0.17, 0.40, dict(gain=-7, rate=0.92))],
  [(123625, 1.36, 1.68, dict(rate=0.88, lp=9000)), (59810, 0.0, 0.16, dict(gain=-7, rate=0.82))]]),
 "shroud_off": dict(level="sfx.soft", trigger=RACK + "the plastic air guide comes up", takes=[
  [(123011, 0.085, 0.42, dict(rate=0.80, hp=110))], [(123011, 3.455, 3.76, dict(rate=0.80, hp=110))],
  [(123011, 1.31, 1.50, dict(rate=0.72, hp=110)), (504146, 0.198, 0.40, dict(gain=-8, rate=0.8, at=0.05))]]),
 "shroud_on": dict(level="sfx.minor", trigger=RACK + "the plastic air guide goes down over the heatsinks", takes=[
  [(123011, 2.445, 2.82, dict(rate=0.80, hp=110))], [(123011, 4.645, 4.98, dict(rate=0.78, hp=110))],
  [(123011, 2.445, 2.70, dict(rate=0.72, hp=110)), (504146, 2.60, 2.80, dict(gain=-7, rate=0.8, at=0.07))]]),
 "caddy_out": dict(level="sfx.minor", trigger=RACK + "the lever of a drive's caddy draws it off its plug, and it slides out of the bay", takes=[
  [(118610, 13.485, 13.60, dict(hp=150, gain=-3)), (511653, 7.60, 8.05, dict(at=0.05, hp=150))],
  [(118610, 10.075, 10.19, dict(hp=150, gain=-3)), (511653, 24.49, 24.86, dict(at=0.05, hp=150))],
  [(56246, 0.0, 0.10, dict(hp=150, gain=-3)), (511653, 25.05, 25.52, dict(at=0.05, hp=150))]]),
 "caddy_in": dict(level="sfx.minor", trigger=RACK + "a drive's caddy reaches its plug at the back of the bay", takes=[
  [(511653, 23.66, 24.02, dict(hp=110)), (118610, 11.395, 11.52, dict(gain=-6, hp=150, at=0.02))],
  [(511653, 21.52, 21.78, dict(hp=110)), (511657, 3.59, 3.74, dict(gain=-5, hp=150))],
  [(511653, 14.045, 14.50, dict(hp=110)), (511657, 5.35, 5.48, dict(gain=-4, hp=150, at=0.02))]]),
 "supply_out": dict(level="sfx.minor", trigger=RACK + "a hot-swap supply leaves its plug and slides out", takes=[
  [(563995, 7.22, 7.40, dict(gain=-2)), (123627, 5.16, 5.68, dict(at=0.05, gain=-2, lp=6000, fo=260))],
  [(563995, 22.515, 22.72, dict(gain=-2)), (123627, 7.145, 7.56, dict(at=0.05, gain=-2, lp=6000, fo=240))],
  [(563995, 3.78, 3.98, dict(gain=-2)), (123627, 17.05, 17.44, dict(at=0.05, gain=-2, lp=6000, fo=240))]]),
 "supply_in": dict(level="sfx.standard", trigger=RACK + "a hot-swap supply is home on its plug, its latch over it", takes=[
  [(123625, 14.35, 14.66, dict(lp=6000)), (563995, 11.45, 11.70, dict(gain=-5, at=0.02))],
  [(123625, 16.425, 16.74, dict(lp=6000)), (563995, 15.075, 15.34, dict(gain=-5, at=0.02))],
  [(123625, 21.405, 21.72, dict(lp=6000)), (563995, 19.71, 20.00, dict(gain=-5, at=0.02))]]),
 "fan_out": dict(level="sfx.minor", trigger=RACK + "a hot-swap fan is pulled up off its plug", takes=[
  [(551315, 1.20, 1.31, dict(hp=120)), (123011, 0.085, 0.36, dict(at=0.04, gain=-3))],
  [(155544, 0.155, 0.32, dict(hp=120, lp=9000, gain=-5)), (123011, 1.31, 1.48, dict(at=0.05, rate=0.9, lp=9000))],
  [(159342, 6.78, 6.90, dict(lp=12000)), (123011, 3.455, 3.72, dict(at=0.04, gain=-3))]]),
 "fan_in": dict(level="sfx.minor", trigger=RACK + "a hot-swap fan goes down into the fan wall and onto its plug", takes=[
  [(123011, 2.445, 2.72, dict(rate=0.94)), (551315, 0.585, 0.72, dict(at=0.05, gain=-3))],
  [(123011, 4.645, 4.90, dict(rate=0.92)), (551315, 1.385, 1.52, dict(at=0.05, gain=-3))],
  [(552444, 0.312, 0.58, dict(hp=110)), (155545, 0.105, 0.24, dict(at=0.05, gain=-3))]]),
 "rack_roll": dict(level="sfx.minor", trigger="the half rack rolls on its castors, out from under the desk or back (rackroll.ts)", takes=[
  [(184309, 0.45, 1.65, dict(rate=0.56, lp=2600, hp=50, fi=300, fo=700)), (123627, 1.70, 3.55, dict(gain=-5, rate=0.9, hp=50, lp=1700, fi=300, fo=700))],
  [(184309, 0.95, 2.15, dict(rate=0.57, lp=2600, hp=50, fi=300, fo=700)), (123627, 8.45, 10.35, dict(gain=-5, rate=0.92, hp=50, lp=1700, fi=300, fo=700))],
  [(184312, 0.20, 1.35, dict(rate=0.55, lp=2600, hp=50, fi=300, fo=700)), (184309, 0.60, 1.80, dict(gain=-3, rate=0.58, hp=50, lp=1900, fi=300, fo=700))]]),
 "rack_stop": dict(level="sfx.minor", trigger="the half rack comes to stand (rackroll.ts)", takes=[
  [(551578, 0.43, 0.80, dict(hp=50, lp=2500)), (511657, 2.10, 2.22, dict(gain=-10, at=0.04))],
  [(551578, 0.17, 0.42, dict(hp=50, lp=2500, rate=0.9)), (511657, 5.35, 5.48, dict(gain=-11, at=0.05))],
  [(551578, 0.43, 0.80, dict(hp=50, lp=2500, rate=0.88)), (511657, 3.59, 3.72, dict(gain=-11, at=0.05))]]),
 "breaker_trip": dict(level="sfx.standard", trigger="a breaker of the room lets go, or the player switches it off (state rule: site.power.circuits closed -> open)", takes=[
  [(577508, 4.95, 5.09, dict(rate=0.72, lp=9000)), (118610, 10.535, 10.72, dict(gain=-3, rate=0.8, hp=90, at=0.012))],
  [(577508, 10.315, 10.46, dict(rate=0.72, lp=9000)), (118610, 13.485, 13.62, dict(gain=-3, rate=0.76, hp=90, at=0.012))],
  [(577508, 11.655, 11.80, dict(rate=0.70, lp=9000)), (118610, 3.78, 3.96, dict(gain=-3, rate=0.8, hp=90, at=0.012))]]),
 "breaker_set": dict(level="sfx.standard", trigger="a breaker of the room is switched on: its lever goes up (state rule: site.power.circuits open -> closed)", takes=[
  [(477512, 0.0, 0.36, dict(rate=0.80)), (118610, 14.60, 14.80, dict(gain=-4, rate=0.82, hp=90, at=0.03))],
  [(477511, 0.0, 0.34, dict(rate=0.80)), (118610, 11.395, 11.58, dict(gain=-4, rate=0.80, hp=90, at=0.03))],
  [(477684, 0.0, 0.32, dict(rate=0.80)), (118610, 6.40, 6.60, dict(gain=-4, rate=0.84, hp=90, at=0.03))]]),
}
LOOPS = {
 "amb_machine_hum_loop": dict(seconds=12, fade=1.0, layers=[(211994, 3.0, 0, -0.6, dict(hp=45)), (211994, 32.0, 0, 0.6, dict(hp=45))]),
 "amb_room_city_loop": dict(seconds=24, fade=1.2, layers=[(473723, 1.8, 0, -0.5, dict(hp=45)), (473723, 3.4, 0, 0.5, dict(hp=45)), (473698, 2.2, -5, 0.0, dict(hp=45))]),
 # the fans of the servers: the computer's air, faster (smaller fans turn faster), and once more as the high air of the fan wall
 "amb_rack_hum_loop": dict(tame=8, trigger="while a server of a rack runs; its level follows how many run, how fast their fans turn and how near the eye is", seconds=16, fade=1.5, layers=[(211994, 4.0, 0, -0.7, dict(hp=80, lp=4200, rate=1.34)), (211994, 31.0, 0, 0.7, dict(hp=80, lp=4200, rate=1.34)),
  (211994, 14.0, -7, 0.0, dict(hp=500, lp=5200, rate=1.80))]),
 # the indoor unit: the steady run of a desk fan, its edge taken off
 "amb_aircon_loop": dict(tame=6, trigger="while the air conditioner moves heat; its level follows how much", seconds=9, fade=1.0, layers=[(191580, 5.9, 0, -0.6, dict(hp=130, lp=1700)), (191580, 6.9, 0, 0.6, dict(hp=130, lp=1700))]),
}
