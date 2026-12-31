/**
 * Short rules shown before the start and during a match. One rule per line; the
 * full rules live in each game's README. Every registered game needs an entry.
 */
export const rulesEn = {
  blackout: `One player reads the task aloud: a category, sometimes with a first letter.
Everyone else calls out a fitting answer. The first correct one wins the round and 1 point.
The reader decides who was first and marks that player.
The winner reads the next task. Most points after all rounds wins.`,
  imposter: `Everyone sees the same secret word, except the imposter. Depending on the setting there may be none.
In Undercover mode the imposter gets a similar word and does not know it.
In turn, each player gives a short clue that shows they know the word without giving it away.
After a discussion, everyone votes for a suspect.
A caught imposter may still guess the word. If it is right, the imposter wins the round.
The imposter gets 2 points for a win, otherwise everyone else gets 1 point. The first to reach the target score wins.`,
  'secret-signals': `The game is played in teams. Each team has one Director, the others are Agents.
Only Directors see which words on the board belong to which team.
On their turn, the Director gives one word and a number: how many of the team’s words it fits.
The Agents reveal words. A word that is not theirs ends the turn.
The first team to find all its words wins. Whoever hits the assassin loses at once or drops out, depending on the setting.`,
  flip7: `On your turn, draw another card or stop and bank your points.
If you draw a number you already have, you are out and score nothing this round.
Seven different numbers end the round at once and bring 15 extra points.
Special cards add points, double your numbers, freeze someone, force three cards or save you once from a duplicate.
The first to reach the target score wins, normally 200 points.`,
  scout: `You may not rearrange your hand. You only choose at the start which way up it is.
On your turn, play neighbouring cards that beat the set on the table: equal numbers or a run.
Or take a card from either end of the table set and insert it anywhere in your hand.
Once per round you may do both in a row (not with two players).
Cards you beat and Scout tokens bring points, cards left in your hand cost points.`,
  estimate: `Everyone secretly estimates the answer to the same question as a number.
After the last estimate the host reveals the answer.
The closest estimate wins 1 point. In a tie, everyone involved gets it.
With “Podium” scoring the three closest estimates earn 3, 2 and 1 point.
Most points after all questions wins.`,
  kritzelagent: `Everyone knows the topic, except the Kritzelagent, who only sees the category.
In turn, each player adds one single stroke to the shared picture, for two passes.
Then everyone votes: who drew without a clue?
An agent who gets caught may still guess the topic. A small typo does not matter.
The agent gets 2 points for staying hidden or guessing right, otherwise everyone else gets 1 point.`,
  'herd-mentality': `Everyone secretly answers the same question. The aim is to think like the others.
Whoever gave the most common answer gets one cow each. In a tie, nobody gets one.
If exactly one player is alone against the majority, that player gets the Pink Cow and cannot win while holding it.
The first to reach the cow target without the Pink Cow wins.`,
  'bluff-quiz': `Everyone invents a believable wrong answer to a curious question.
Then all bluffs appear, mixed with the real answer. Choose the one you believe.
Finding the real answer: 2 points.
Every player who falls for your bluff: 1 point.
Writing the real answer yourself: 3 points, and you sit out the vote.
In number bluff every answer is a whole number, and they are listed by size for the vote.`,
  krakelpost: `Everyone writes a sentence and passes it on.
Whoever gets a text draws it. Whoever gets a drawing describes it.
You only ever see the last sheet, never what came before.
At the end the host reveals every chain sheet by sheet. There are no points, only surprises.`,
  fingerzeig: `Each question asks who in the group it fits best.
Everyone secretly points at one player. Pointing at yourself is allowed.
Whoever points with the majority gets 1 point. A majority needs at least two votes.
Most points after all rounds wins.`,
  peilung: `One player sees a secret spot on a scale between two opposites and gives a hint without numbers.
The others move their slider to where they think the hint belongs.
The closer to the spot, the more points: up to 4 per guess.
Together, you collect points as one team. Against each other, everyone plays alone, and the hint giver gets the average.`,
  wortsperre: `Two teams take turns. One player explains words out loud to their own team against the clock.
The word itself and the five forbidden words on the card must not be used.
The other team sees the card too and presses “Forbidden!” when one slips out.
A correct word is worth 1 point, a forbidden one costs 1 point. Skipping costs only time.
After each turn the host can correct disputed cards. Most points wins.`,
  pinselblitz: `One player picks one of three words and draws it. Letters and numbers are not allowed.
Everyone else types guesses at the same time. Capital letters, spaces and articles do not matter.
A correct guess is worth 100 points at once and falls to 40 by the end of the time.
The drawer gets the average of what the others scored, so a clear picture pays off.
At half time and at three quarters, one letter of longer words appears.
Everyone draws equally often. Most points wins.`,
  tierlist: `Everyone secretly sorts the same eight things into the tiers S, A, B, C and D. S is the best.
All lists together make the group list: for each item, the middle placement counts.
An exact match scores 2 points, one tier off scores 1 point.
If the middle falls between two tiers, both count as a match.
Then you see what you disagree about most. Most points wins.`,
  zeitstrahl: `The timeline starts with three events and their years.
Each round adds a new one. Everyone secretly picks the gap it belongs in.
The right gap scores 2 points, the gap right next to it scores 1 point.
Then the event joins the line with its year, and the gaps get tighter.
With a time limit, the last gap you tapped counts. Most points wins.`,
};

export type RulesMessages = typeof rulesEn;
