/* WALKTHROUGH WORDS. Everything the walkthrough says is here, so it can be edited without touching the code.
   Keep the parts in {braces}: the simulator fills them in. */
(function (root) {
root.WRWalkText = {
  title: 'Walkthrough',
  start: {
    ask: 'Design a water reuse system in 9 steps. You can close this at any time and keep your work.',
    fresh: 'Start a new project', mine: 'Use my current project', example: 'Use the example project',
    unsaved: 'A new project replaces {project}. Save it first?', saveNew: 'Save it, then start new', justNew: 'Start new without saving', back: 'Go back',
    resume: 'You stopped at step {n}: {title}.', cont: 'Continue', over: 'Start over'
  },
  words: { needed: 'Needed', optional: 'Optional', done: 'Done', again: 'Check again', skipped: 'Skipped', draft: 'Draft', todo: 'Not done', why: 'Why this matters', all: 'All steps', open: 'Go to the {screen} screen', back: 'Back', skip: 'Skip', next: 'Next step', finish: 'Finish' },
  again: 'Something this step depends on has changed. Check that it\'s still right, then press Next step.',
  steps: [
    { title: 'Location', do: 'Type the address, pick a match, then press Look up local data. Review what it finds and accept it.', why: 'Rain, climate, utility prices and the rules all depend on where the building is.',
      offline: 'The address lookup isn\'t available. Press Type each value and enter what you know. Your water bill and a nearby weather station are good sources.', typed: 'If the lookup fails or a value is missing, press Type each value.' },
    { title: 'Building', do: 'Describe the building. Rough numbers are fine for a first look, and you can change them later.', why: 'How many people there are, and when, decides how much water is made and used. Floors and size decide pump and pipe costs.', other: 'Water use and opening hours', bills: 'Water bills or meter readings', billsWhy: 'A year of bills makes the water use estimate much better', more: 'If different people use the building, press "Add another group of people".' },
    { title: 'Water sources', do: 'Choose at least one source to collect.', why: 'More sources give more water, but dirtier water needs more treatment. Separate drains add cost.',
      src: { rain: 'Rainwater runs off the roof. It\'s the cleanest, but it only comes when it rains.', grey: 'Greywater comes from showers, bathroom taps and laundry. It\'s steady and needs moderate treatment.', black: 'Blackwater comes from toilets and kitchens. There\'s always some, but it needs the most treatment.' }, makes: 'This building makes about {v}.', roof: 'Enter the roof area first.' },
    { title: 'End uses', do: 'Choose where the treated water goes.', why: 'You only save the water you can use. Aim for demand close to supply.', supply: 'Supply from your sources: {v}', demand: 'Demand from your uses: {v}', less: 'Supply is below demand, so mains water covers the rest.', more: 'Supply is above demand, so some water goes to the sewer or storm drain.',
      unlisted: 'No published germ target covers this use: {use}. The design will use the indoor target and show a warning.' },
    { title: 'Rates', do: 'Enter what the building pays for water, sewer and electricity. A recent bill shows all three.', why: 'Savings come from these prices.', skip: 'You can skip this. Savings and payback stay hidden until the water and sewer rates are confirmed.' },
    { title: 'Treatment design', do: 'Compare the ready-made designs below and choose one. You can change any part later.', why: 'Each design has to remove enough germs for its sources and uses. The cheapest one isn\'t always the best fit.', checking: 'Checking this design…', replace: 'Choosing one replaces the current design. Undo brings it back.', mine: 'Your current design', keep: 'You can keep it and press Next step.', units: 'What each part does',
      kinds: { one: ['One treatment line', 'All the water follows one path.'], separate: ['Separate lines', 'Each source gets its own treatment.'], combined: ['One combined line', 'All sources mix and share one treatment.'], cascade: ['Rain tops up', 'Rain overflow tops up the other source.'] } },
    { title: 'Run and fix', do: 'Press {run}. The simulator then checks every day of the year.', why: 'A design can look right and still fail on a busy day, a cold day or when a unit is down.', fixDo: 'Go through each problem. Use the suggested fix, or change the design yourself, then run it again.', okDo: 'The design passes the checks this tool can make. Read any warnings before you go on.', of: 'Problem {n} of {all}', wof: 'Warning {n} of {all}', nofix: 'There\'s no automatic fix for this one. Press Show me to see where it is.', finding: 'Looking for a fix…', draft: 'Continue with a draft', draftNote: 'You can go on without fixing this. The report will be marked as a draft, and this step stays unfinished.' },
    { title: 'Improve', do: 'Try any of these tools, or skip them.', why: 'They show whether a different size would do better, and how sure you can be of the result.', time: 'Takes {t}.', rates: 'Needs the water and sewer rates.', rerun: 'If you apply new sizes, the design runs again.',
      tools: { size: ['Find the best size', 'Which tank and unit sizes work best?'], range: ['Likely range', 'How much could the cost and savings vary?'], stress: ['Stress test', 'What happens in a dry year, a breakdown or a busy week?'] } },
    { title: 'Report', do: 'Read how far to trust the result, then download the report and save the project.', why: 'The report is for people who weren\'t here. The project file lets you come back and change things.', name: 'Project name', client: 'Client', logo: 'Logo', trust: 'Read "How far to trust this"', read: 'I\'ve read it', download: 'Download the report', save: 'Save the project file' }
  ],
  end: { title: 'Finished', pass: 'You have a design and a report. This isn\'t an approval: a licensed engineer and the local authority still have to review it.', draft: 'You have a draft. The design still has problems, so don\'t use it for decisions.', design: 'Design', status: 'Status', cost: 'Cost to build', water: 'Water saved a year', nc: 'Not checked', quotes: 'Get next', mid: '{v}, middle estimate', close: 'Close the walkthrough' }
};
})(typeof window === 'undefined' ? globalThis : window);
