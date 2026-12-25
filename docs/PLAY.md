# Play a round and write your own quiz

[Wedding Prep](../README.md)

## Rehearse in one tab

[Open the browser demo](https://kennot90.github.io/Wedding-Game-Prep/) to try a sample wedding without an account, installation, or download. The [in-app guide](https://kennot90.github.io/Wedding-Game-Prep/#guide) is under **How to use** on a laptop or **Guide** on a phone.

1. Choose **Start game** to play as Alex. Tap the map near the Merlion in Singapore, then choose **Confirm**. This first round is practice.
2. Choose **Big screen** at the top to see the answer. Switch back to **Guest** for the next question. Choose **Host** to pause the game or **Reset to lobby** to end the rehearsal.
3. To try joining with your own name, start in **Guest**, choose a language and join. Switch to **Host** and choose **Start game**.
4. In the lobby, open **Quiz → Edit**, change a question and choose **Save quiz**. Return to **Host controls → Start game** to play your version. In **Seating**, drag a sample guest to a chair or choose **Room** to arrange the tables.

Stay in the same tab to keep your game and edits. Refreshing or opening a link in another tab starts a fresh demo. Maps and place searches use online services. Use sample details when practising.

[![Wedding Prep host controls with the Start game button and the Host, Guest and Big screen tabs](quiz-preview.png)](https://kennot90.github.io/Wedding-Game-Prep/)

## Choose your languages

[Open the quiz editor](https://kennot90.github.io/Wedding-Game-Prep/#quiz) while the game is in the lobby. The same controls are in **Host → Quiz** at a live wedding.

1. Choose **First language** and **Second language**. The sample starts in English and Chinese. For an English and Spanish wedding, change **Second language** to **Español (ES)**.
2. Check the two titles, then choose **Edit** on each round. Write the question and answers in both languages. **Save quiz** flags missing translations.
3. Open **Guest** to check the two choices. Open **Big screen** to see both languages in the order you selected. Stay in the same demo tab and choose **Export questions** to keep your work.

[![Quiz editor showing two language selectors and two title fields for English and Spanish](languages.png)](https://kennot90.github.io/Wedding-Game-Prep/#quiz)

The **first language** sets the map labels for the quiz editor and the big screen. Guests see maps in their own selected language. The projector shows the question and answer in both languages. Map providers may use local names where translations are missing. If you change languages after Google Maps loads, the app can switch to OpenStreetMap so you can keep editing without a reload.

You can pair any two of English, Simplified Chinese, Spanish and Burmese. Switching languages keeps your earlier translations. The host controls are in English. [Find seat](https://kennot90.github.io/Wedding-Game-Prep/#seat) has its own language menu. Try searching for `မေသက်` to see a sample seat.

## Write a question about the couple

You can edit questions while the game is in **Lobby**. In **Quiz**, choose **Edit** on a sample round or scroll down to **+ Choice round**.

| Field    | English                   | 中文                   |
| -------- | ------------------------- | ---------------------- |
| Question | Where was our first date? | 我们第一次约会在哪里？ |
| Option 1 | A café                    | 咖啡馆                 |
| Option 2 | A park                    | 公园                   |

1. Write two to four choices (A–D) in both languages. This example uses English and Chinese.
2. Select the circle beside the right option. Check the **Correct answer** label. Choose a time limit, for example 20 seconds.
3. Select **Save quiz**. Wait for **Quiz saved** or **All changes saved**. Select **All rounds** to return to the list.

![Example of a bilingual question with the first option marked correct and Save quiz at the bottom](question.png)

## Add a photo and map question

1. Choose **+ Map round**. Ask a question such as "Where did we get engaged?"
2. Select **Upload photo** and pick a JPEG, PNG, or WebP. If the photo contains a location, check the suggested answer pin. Otherwise search for the place or tap the map.
3. Drag the pin to the correct spot. Fill in both **Answer name** fields. These names appear after the round.
4. Under **How close counts?**, choose a distance that suits the question. Choose **Show guests' starting view** to check how much of the map guests see.
5. Select **Save quiz**. Use the arrows in **All rounds** to move practice rounds to the top. Keep at least one scored question. Delete unwanted sample rounds and save again.

An accurate pin earns more points. Faster answers earn more points at the same accuracy. A pin left on the map counts when time runs out. For multiple choice, one tap locks the answer immediately.

Maps work with OpenStreetMap by default. You can [set up Google Maps](MAPS.md) on your own site.

## Reveal the answer

On the projector, guests see how the room voted. Each phone shows the guest’s own answer and points.

<p>
  <a href="answer.png"><img src="answer.png" width="77%" alt="Five of ten guests picked the correct answer, the bride."></a>
  <a href="answer-phone.png"><img src="answer-phone.png" width="20%" alt="Maya sees that she picked the bride and earned 920 points."></a>
</p>

## Keep your work

Before refreshing, choose **Save quiz → All rounds → Export questions**. Keep the downloaded `quiz.json` private. It includes the correct answers and map pins. Save your original photos separately.

1. Sign in to **/admin** on your [wedding site](HOSTING.md) or [laptop](LAPTOP.md).
2. In the lobby, choose **Quiz → Import browser quiz**. Select `quiz.json`, then **Preview questions**.
3. Check the answers and add your clue photos again. **Save quiz** replaces all the existing rounds.

To keep your seating plan, choose **Seating → Room → Save plan**. See [moving your seating plan](SEATING.md#plan-round-and-rectangular-tables).
