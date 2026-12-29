# ScopeSchool

An interactive course on video scopes for beginner colorists and editors. Students grade real photos with color wheels or sliders, watch the scopes respond, and learn what the scopes are telling them.

**Open the course: https://rye-jenkins.github.io/scopeschool/**

![Pushing the Offset wheel away from red until the three traces of the RGB parade line up](docs/cast.gif)

It is the partner course to [Your 1st AC](https://github.com/Rye-Jenkins/your1stAC), which teaches exposure on set. This one starts where the footage reaches the edit. It runs in a web browser, with nothing to install and no account, and it does not depend on any one editing program.

## The lessons

1. [Why use scopes](https://rye-jenkins.github.io/scopeschool/#why)
2. [The colorist's tools](https://rye-jenkins.github.io/scopeschool/#tools)
3. [Histogram](https://rye-jenkins.github.io/scopeschool/#histogram)
4. [Waveform](https://rye-jenkins.github.io/scopeschool/#waveform)
5. [The RGB parade](https://rye-jenkins.github.io/scopeschool/#parade)
6. [Vectorscope and skin tones](https://rye-jenkins.github.io/scopeschool/#vectorscope)
7. [Balance a shot](https://rye-jenkins.github.io/scopeschool/#balance)
8. [Match two shots](https://rye-jenkins.github.io/scopeschool/#match)
9. [Legal levels and delivery](https://rye-jenkins.github.io/scopeschool/#levels)
10. [HDR scopes](https://rye-jenkins.github.io/scopeschool/#hdr)

There are 43 challenges. Each one shows which goals have been met as you work.

## How it works

Set the bright end with gain, then place the face with gamma, and watch the waveform:

![A dark portrait is brightened while its waveform rises to the target levels](docs/waveform.gif)

Clear one cast from five portraits. Every complexion returns to the same skin tone line, while the brightness of each face stays its own:

![A green cast is removed from five portraits, and all five faces move onto the skin tone line of the vectorscope](docs/skin.gif)

Match a close-up to a wide shot by comparing the objects they share:

![The color of a close-up is adjusted until it matches the wide shot beside it](docs/match.gif)

## For teachers

- Every lesson has its own link, so you can assign one at a time.
- Each lesson opens with a plain explanation, then a picture to grade, challenges with measurable goals, and the science.
- Progress is saved only in the student's own browser. Ask for a screenshot of the completed challenges if you need to check work.

## Run it offline

Download the code (Code, then Download ZIP), unzip it and open `index.html`. The lessons work without a connection. The fonts and outside links need one.

## What is real and what is simulated

The photos are real, and the scopes measure their actual pixels. The color casts and exposure faults are added in the lesson. The gray ramp is drawn. In the matching lesson, the close-up is cropped from the same photo as the wide shot. In the HDR lesson, SDR photos are converted with a simple formula and the extra brightness of the lamps is calculated. The grading controls use common formulas, and editing programs differ in the details.

## Photo credits

- Portrait of Eileen Collins: NASA, public domain
- Portraits of [Christina Koch](https://images.nasa.gov/details/jsc2018e095073_alt), [Jonny Kim](https://images.nasa.gov/details/jsc2024e052605_alt), [Raja Chari](https://images.nasa.gov/details/jsc2021e013795_alt), [Jeanette Epps](https://images.nasa.gov/details/jsc2023e047050_alt) and Leland Melvin ([in a spacesuit](https://images.nasa.gov/details/jsc2007e036047), [in a suit](https://images.nasa.gov/details/201101060002HQ)): NASA
- Launch pad: SpaceX, released to the public domain
- Coffee: Rachel Michetti, CC0

The first, the launch pad and the coffee come from the sample images in [scikit-image](https://scikit-image.org/). The other portraits come from the NASA Image and Video Library and are cropped. The people and companies shown have no connection to this project and do not endorse it.

## The files

| File | What it holds |
| --- | --- |
| `grade.js` | The grading math, the scopes, and the video and HDR scales |
| `lesson.js` | Lesson text, shots, challenges and sources |
| `app.js` | Wheels, sliders, navigation and saved progress |
| `photos.js` | The photos, embedded so the page works offline |

There is no build step. Edit a file and reload the page.

## License

You can use, adapt and share this course, including your own versions, under the [MIT License](LICENSE). Keep the copyright and license notice with any copy. The photos keep their own terms. NASA allows its images in teaching material, but the people in them must not be used to advertise or endorse anything. Read [NASA's image guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) before any commercial use.
