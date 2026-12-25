# Arrange tables and help guests find their seats

[Wedding Prep](../README.md)

On your live site, open **/admin → Seating** to edit your plan. The links below open a separate demo with sample guests.

## Try drag and drop

[Open the seating planner](https://kennot90.github.io/Wedding-Game-Prep/#seating). Drag **Jordan Chen** from **Unseated** to **Seat 4** at **Table 1**. Release when the green ring appears. On a phone, press and hold the name before moving it.

[![Jordan Chen moves from the unseated list to the fourth chair at Table 1](seating.gif)](https://kennot90.github.io/Wedding-Game-Prep/#seating)

Choose **Room** and drag the rectangular **Table 2** into place. On a phone, press and hold before dragging. Use the arrows to move it a little, or use the slider to rotate it. Changing the shape or angle keeps everyone’s seat number.

[![Round and rectangular tables on the same floor plan with Table 2 turned to 45 degrees](seating-room.png)](https://kennot90.github.io/Wedding-Game-Prep/#room)

Choose **Find seat** in the same tab and search for **Jordan Chen**. The guest sees the table, seat number, and a gold dot marking their chair. Search for **Jamie Lim** to see the rotated table. To try a fresh [guest lookup](https://kennot90.github.io/Wedding-Game-Prep/#seat), search for **Alex Tan** or **林小雨**.

## Plan round and rectangular tables

1. In [Seating](https://kennot90.github.io/Wedding-Game-Prep/#seating), choose **Round** or **Rectangular**, pick 2 to 16 seats, then choose **Add table**. You can change the shape on any table card. Rectangular tables with five or more seats include a chair at each end.
2. Use **Paste a list** for one guest per line. Drag guests to the numbered chairs.
3. In [Room](https://kennot90.github.io/Wedding-Game-Prep/#room), select a table and drag it. Use **Move** for small adjustments. Turn the table by 15° or 90°, or use the slider to set any whole degree. Add landmarks such as the stage and entrance.
4. On a live site, wait for **All changes saved**. In the browser demo, choose **Save plan** below the floor plan before refreshing. Keep `seating-plan.json` private. It includes guest names and notes.
5. To use the plan again, choose **Room → Open plan** and select the file. Check the guest and table counts before confirming **Replace plan**. This replaces the current seating plan.

[![A round table and a rectangular table with numbered chairs and guest lists](seating-tables.png)](https://kennot90.github.io/Wedding-Game-Prep/#seating)

| Drag a name to the highlighted chair                                                   | Check the result on a phone                                                                                           |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| [![Jordan Chen above the highlighted fourth seat](seating-drag.png)](seating-drag.png) | [![Jordan Chen finds Table 1, Seat 4 and the stage and entrance on the floor plan](seat-lookup.png)](seat-lookup.png) |

**Which link should I use?**

- **Trying it out** — [Find a sample seat in your browser](https://kennot90.github.io/Wedding-Game-Prep/#seat). No Docker setup needed.
- **Testing on your laptop** — [Open the local seat page](http://127.0.0.1:3090/seat) only after starting Wedding Prep in Docker. If the browser cannot connect, start the app from the same folder and wait for **Connected** in Host controls.
- **At the wedding** — Send guests your own website address ending in **/seat**. Anyone with that link can search by name. There is no guest PIN.

**Import CSV** adds people to the current plan. Create tables first and use the columns `Name,Table,Seat,Note` in that order. Unmatched names stay unseated. Check the result before sharing it. CSV keeps the guest list and seat assignments. Use **Save plan** to keep table shapes, angles, positions, and landmarks too.
