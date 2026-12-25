# Make a wedding slideshow

[Wedding Prep](../README.md)

## Put your own photos on the welcome screen

[Open the slideshow editor](https://kennot90.github.io/Wedding-Game-Prep/#slideshow) to try it privately. The demo keeps photos in this tab until you refresh. For the wedding, sign in to **/admin** on your live site and open **Slideshow**.

**Each album is one slide.** Give each part of your story its own name. For example, “How we met” could show a single photo and “Our first trip” could show three together.

1. Choose **Start with my photos → Start fresh**. Enter an **Album name**. It appears above the photos on the big screen. Add a translation if you want both languages shown.
2. Choose **Add photos** or drop one to three photos into the album. Use JPEG, PNG or WebP, up to 30 MB each. You can [check and convert photos](#check-and-convert-photos) first. Export iPhone HEIC photos as JPEG first. If you pick more than will fit, the editor asks before creating extra albums.
3. Choose **+ Add album** for the next topic. Drag albums into order or use the arrows. Drag a photo to another album to move it, or drop it onto a photo in a full album to swap them. The first photo in the first nonempty album becomes the welcome background.
4. Choose **Preview** beside an album to check that slide. Under **Welcome screen**, enter your names, occasion, date and venue in the two languages saved in **Quiz**. Enter shared names once. Identical text appears only once. Editing one translation preserves the other. Set the timing for the welcome card (4–60 seconds) and each album (4–30 seconds). Choose **Preview** at the top to watch the whole loop. Empty albums are skipped.
5. Choose **Save slideshow**. In **Host controls**, choose **Welcome** and open the big screen. An open projector picks up saved changes automatically. The welcome screen keeps your names and wedding details centered. Switch to **Game lobby** to show guests the QR code and room number.

[![Two separately titled slides, Places we love and Our first road trip](slideshow.png)](https://kennot90.github.io/Wedding-Game-Prep/#slideshow)

**Who can see the photos?** Anyone who can open your live projector link can view the saved slideshow. A 30-second photo break shows two photos full screen for 15 seconds each. The next break continues with the next pair. Each photo gets at least five seconds on the timer, so a short break may end before the second photo. Keep your original files. The server saves resized copies without location metadata.

**Want to start over?** Choose **Discard changes** before saving, **Restore sample photos** in the demo, or **Restore original albums** on the live site. Restoring albums keeps your wedding details. Preview the result before saving.

## Check and convert photos

On the host page, choose **Photo tools**. You can also [try it in your browser](https://kennot90.github.io/Wedding-Game-Prep/#photos). This optional step makes copies on your device. The live Quiz and Slideshow editors already resize original uploads automatically.

1. Choose **Slideshow** (1,920 px), **Quiz clue** (1,600 px) or **Guest phone** (1,080 px). The size applies to the longest edge. Smaller photos keep their size.
2. Choose or drop one or more JPEG, PNG or WebP files. Each can be up to 30 MB and 100 megapixels. Export HEIC files as JPEG first.
3. Compare the original dimensions and file size with the WebP copy. Switch presets to compare sizes. Select **Save WebP** beside any copy you want to keep. Browsers without WebP export show **Save PNG** instead. The live server always creates WebP copies. Exact file sizes can vary.
4. Add photos in **Slideshow** or **Quiz** when you’re ready. **Use the original for a location clue** if you want the live editor to suggest the answer pin. Converted copies omit GPS and other camera details.

## What guests see on the big screen

**As guests arrive**, choose **Host controls → Welcome**. In Docker, select **Open big screen window** and move that window to the projector. In the demo, select **Big screen**. Your names, date and venue appear in the center, followed by your photos. [Give each slide a name](#put-your-own-photos-on-the-welcome-screen) such as “How we met” or “Our first trip”.

[![Alex and Sam’s welcome screen with a centered greeting, date and venue in English and Chinese](welcome.png)](https://kennot90.github.io/Wedding-Game-Prep/#screen)

**When the emcee is ready**, switch to **Game lobby**. The projector shows a QR code and room number. Wait for guests’ names to appear under **Players**, then choose **Start game**.

| Where you’re playing                                                  | How to join                                                                                            |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [Browser demo](https://kennot90.github.io/Wedding-Game-Prep/)         | Choose **Guest** in the same tab. Scanning the demo QR starts a separate rehearsal on the phone.       |
| [Docker on one laptop](LAPTOP.md#start-wedding-prep)                  | Open the [Guest tab](http://127.0.0.1:3090/play) on that laptop. The default address works only there. |
| [Private Wi-Fi](PHONE-REHEARSAL.md) or [a hosted wedding](HOSTING.md) | Guests scan the lobby QR on their phones to join the same game. Guests only need a browser.            |
