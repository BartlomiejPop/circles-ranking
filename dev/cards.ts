/** The score picture of each level, for a look at the contrast. */
import '@fontsource/bruno-ace-sc';
import '@fontsource-variable/outfit';
import { STAGES } from '../src/core/stages';
import { createScoreCard } from '../src/ui/scoreCard';

const texts = { score: 'Score', level: 'Level', streak: 'Best streak' };
for (const { index, minScore } of STAGES) {
  const card = { score: minScore + 1234, stageIndex: index, maxStreak: 87 };
  const picture = await createScoreCard(card, texts);
  const image = new Image(360, 360);
  if (picture) {
    image.src = URL.createObjectURL(picture);
    image.title = `${Math.round(picture.size / 1024)} KB`;
  }
  document.body.append(image);
}
document.body.dataset.ready = 'yes';
