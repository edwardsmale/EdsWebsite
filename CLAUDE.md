# EdWeb

## JavaScript

### The spread operator

Don't use the spread operator (`...`) except in very lightweight situations.  It's slow for long
lists, and spreading one into a call's arguments throws an error if it's too long.

- Never use it in `Math.min` or `Math.max`, however short the list.  On pages with Ren, use
  `Ren.ArrayUtils.minValue` and `maxValue` (they return 0 for an empty list), or else a loop.
- Never use it to pass a list that could be long to `push`, `unshift` or any other function.  Use a
  loop or `concat`.
- To copy or join lists, use `slice`, `concat` or `Array.from`.
- Don't use it in code that runs many times, such as inside busy loops.

It's fine for copying a small object with a few changes, for short, fixed lists, and for rest
parameters, all outside busy loops.

### Line length

Lines should be at most 100 characters, including their indentation.  The exceptions are
those that can't sensibly be split, such as an icon's path.

### Curly braces

An `if` whose body is a single line goes all on one line, without curly braces, if that's within
the line length limit:

```js
if (!track) return;
```

Use curly braces for everything else, with the body on its own line and the closing brace on its
own line beneath it:

- An `if` that would be too long on one line.  Never put a body without braces on the next line.
- An `if` with an `else if` or an `else`.  Every branch has braces, however short.
- `for`, `while` and any other loop or block, even if the body is short and would fit.

```js
if (isFirst) {
    showFirst();
}
else {
    showOther();
}

for (const value of values) {
    total += value;
}
```

### Function calls

When a call is spread over several lines, each argument goes on a line of its own, and so does each
property of an object declared among them:

```js
segments.push(
    ramp,
    {
        startTime: to,
        rate,
        endTime: Infinity
    });
```

- An object with only one property can stay on one line, such as `{ passive: true }`.
- A function that's the last argument can start on the call's line, if the other arguments are on
  that line too:

```js
button.addEventListener("click", (event) => {

    event.stopPropagation();
    onClick(event);
});
```

### Comments

There's no blank line before a comment between an object's properties:

```js
const deck = {
    stopTime: Infinity,
    // The beat index the clicks have been scheduled up to.
    clickedUpTo: -1
};
```

Put two spaces after a full stop.  The one exception is a line that's just too long for its last
word: use a single space in it if that keeps the word from wrapping onto the next line.
