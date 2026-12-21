# Digital Monty

Monty is a white great pyrannese pitbull mix. I want to make a simple virtual pet desktop game for my girlfriend's mac that sits above the desktop but behind apps.

Monty should be about 500px tall and 200px wide. Flip this when walking or side full body

A few mechanics:
1. Monty will be created into a series of 2d sprites
    2. Sprites: Face animations, walk animations, 1 jump sprite, behind means tail wagging, petting face animations
2. Monty will default in a sitting position in a headshot where you can click and rub to pet
3. Clicking once will create 3 buttons around him and show a full body resting sitting position
    1. Buttons will be animated in and open behind him
    2. 1 button for each action, top left of him, top middle, & top right
4. Actions:
    1. Feed
    2. Stats
    3. Play
5. Size: Monty's full body sitting sprite will changes body size based on a 1/10 scale of how fed he is.
    1. Super skinny
    4. Give him a 6 pack similar to a human chest
    10. Extremely fat
6. Feed
    1. A treat appears above monty
    2. If treat is clicked it falls into his mouth
    3. If treat is dragged he will eat it if it's in one spot over his character
    4. Eating a treat adds +1 to size
7. Stats
    1. Pull up the JSON holding Monty's stats(currently just size)
8. Play
    1. Creating a angry birds style game using a tennis ball. Monty will jump and catch according to the trajectory of the ball. He will only move vertically, air and falling can be one sprite and move up and down on the screen
    2. Ending this catch will trigger -1 to size
