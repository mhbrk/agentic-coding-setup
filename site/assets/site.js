/* Renders the guide from the JSON files in ../data. No dependencies, no build step.
   Pages call Guide.home(), Guide.tool() or Guide.terminals() after setting data-root on <html>. */
(function () {
  'use strict';

  var ROOT = document.documentElement.getAttribute('data-root') || '';

  var LEVELS = {
    start: { label: 'start here', cls: 'lv-start', rank: 0 },
    next: { label: 'next', cls: 'lv-next', rank: 1 },
    advanced: { label: 'advanced', cls: 'lv-adv', rank: 2 }
  };

  // "Runs on" answers one question only: where the agent runs commands and edits files.
  // It is not about what is sent to the model: every option sends the code it reads to the vendor's model.
  var RUNS_ON = {
    'local': { cls: 'own', label: function () { return 'your machine'; } },
    'vendor-cloud': { cls: 'cloud', label: function (tool) { return tool.vendorCloud; } },
    'own-server': { cls: 'server', label: function () { return 'your own server'; } },
    'varies': { cls: 'host', label: function () { return 'depends where you run it'; } }
  };

  // Tool-specific fields, in display order. A field an option leaves out is not shown.
  var FIELDS = [
    ['vendorTerm', 'What the vendor calls it'],
    ['needs', 'What it needs first'],
    ['reach', 'What it can reach'],
    ['carriesOver', 'What carries over from your local configuration'],
    ['comesBack', 'How the work comes back'],
    ['cost', 'What it costs against your plan']
  ];

  // Fields for the terminals on the "Running several agents" page, in display order.
  var TERMINAL_FIELDS = [
    ['platforms', 'Where it runs'],
    ['cost', 'Licence and price'],
    ['agents', 'Which of this guide\u2019s agents its docs name'],
    ['status', 'How it knows an agent needs you'],
    ['keeps', 'What survives closing it or a restart'],
    ['remote', 'Other machines'],
    ['control', 'How an agent can drive it'],
    ['also', 'Also']
  ];

  var LEVEL_NOTE = 'The levels are a suggested learning order inside one tool, not an official ranking. ' +
    'Don\u2019t compare them across tools: what is advanced in one may be the default in another.';

  var MODEL_NOTE = 'Running on your machine does not keep your code on it: with every option, the code the agent reads is sent to the vendor\u2019s model.';

  var DISCLAIMER = 'This guide is independent and is not affiliated with Anthropic, OpenAI or Google. ' +
    'Product names belong to their owners.';

  var TERMINALS_DISCLAIMER = 'This guide is independent and is not affiliated with Anthropic, OpenAI or Google, ' +
    'or with the makers of the terminals listed here. Product names belong to their owners.';

  var TERMINALS_PAGE = 'terminals/';

  /* ---------- small DOM helpers ---------- */

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === 'class') node.className = attrs[key];
      else if (key === 'text') node.textContent = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    [].concat(children || []).forEach(function (child) {
      if (child == null) return;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  // Plain text from the data files, with `backticks` shown as code. Never HTML.
  function rich(text) {
    var frag = document.createDocumentFragment();
    String(text).split('`').forEach(function (part, i) {
      if (!part) return;
      frag.appendChild(i % 2 ? el('code', { text: part }) : document.createTextNode(part));
    });
    return frag;
  }

  function link(href, text) {
    return el('a', { href: href, text: text });
  }

  function sourceLink(url) {
    return link(url, url.replace(/^https?:\/\//, ''));
  }

  function date(iso) {
    var months = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
      'August', 'September', 'October', 'November', 'December'];
    var parts = iso.split('-');
    return Number(parts[2]) + ' ' + months[Number(parts[1]) - 1] + ' ' + parts[0];
  }

  function levelTag(level) {
    return el('span', { class: 'tag ' + LEVELS[level].cls, text: LEVELS[level].label });
  }

  function runsOnTag(tool, runsOn) {
    var def = RUNS_ON[runsOn];
    return el('span', { class: 'tag ' + def.cls, text: def.label(tool) });
  }

  function factList(fields, details) {
    var facts = el('dl', { class: 'facts' });
    fields.forEach(function (field) {
      var value = details && details[field[0]];
      if (!value) return;
      facts.appendChild(el('dt', { text: field[1] }));
      facts.appendChild(el('dd', {}, rich(value)));
    });
    return facts;
  }

  function unverifiedNotes(list) {
    return (list || []).map(function (text) {
      return el('div', { class: 'unverified' }, [el('b', { text: 'Unverified: ' }), rich(text)]);
    });
  }

  function sourceLine(entry) {
    var src = el('div', { class: 'src' }, ['Source: ', sourceLink(entry.source)]);
    (entry.sources || []).forEach(function (url) {
      src.appendChild(document.createTextNode(', '));
      src.appendChild(sourceLink(url));
    });
    src.appendChild(document.createTextNode('. Checked ' + date(entry.checked) + '.'));
    return src;
  }

  function wordList(pairs) {
    var words = el('dl', { class: 'words' });
    pairs.forEach(function (pair) {
      words.appendChild(el('dt', { text: pair[0] }));
      words.appendChild(el('dd', { text: pair[1] }));
    });
    return words;
  }

  function allOptions(tool) {
    return tool.groups.reduce(function (list, group) {
      group.options.forEach(function (option) { option.group = group.name; });
      return list.concat(group.options);
    }, []);
  }

  function getJSON(path) {
    return fetch(ROOT + path).then(function (res) {
      if (!res.ok) throw new Error(path + ': ' + res.status);
      return res.json();
    });
  }

  function loadTools() {
    return getJSON('data/tools.json').then(function (registry) {
      return Promise.all(registry.tools.map(function (entry) {
        return getJSON('data/' + entry.file).then(function (tool) {
          tool.page = entry.page;
          return tool;
        });
      }));
    });
  }

  /* ---------- shared page parts ---------- */

  function topBar(homeLink) {
    var labels = { auto: 'theme: auto', light: 'theme: light', dark: 'theme: dark' };
    var order = ['auto', 'light', 'dark'];
    var current = 'auto';
    try { current = localStorage.getItem('theme') || 'auto'; } catch (e) { /* storage blocked */ }
    var button = el('button', { class: 'theme', type: 'button', text: labels[current] });
    button.addEventListener('click', function () {
      current = order[(order.indexOf(current) + 1) % order.length];
      if (current === 'auto') document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', current);
      try { localStorage.setItem('theme', current); } catch (e) { /* storage blocked */ }
      button.textContent = labels[current];
    });
    return el('div', { class: 'top' }, [homeLink ? link(ROOT || './', '\u2190 All tools') : null, button]);
  }

  function footer(lines, disclaimer) {
    return el('footer', {}, lines.concat([disclaimer || DISCLAIMER]).map(function (line) {
      return el('p', {}, typeof line === 'string' ? line : line);
    }));
  }

  function fail(app, err) {
    app.textContent = '';
    app.appendChild(el('p', { text: 'The guide\u2019s data could not be loaded. Reload the page to try again.' }));
    if (window.console) console.error(err);
  }

  /* ---------- home page ---------- */

  var QUESTIONS = [
    { runsOn: 'local', q: 'Commands and edits should happen on my computer', a: 'Runs on your machine' },
    { runsOn: 'vendor-cloud', q: 'A copy of my repository can run on the vendor\u2019s servers', a: 'Runs in the vendor\u2019s cloud' },
    { runsOn: 'own-server', q: 'My code is on a server I manage', a: 'Runs on your own server' }
  ];

  var WORDS = [
    ['Coding agent', 'A program that reads your code, edits files and runs commands to finish a task you describe, instead of only suggesting text.'],
    ['Session', 'One conversation with the agent, working on one task at a time.'],
    ['Subagent', 'A helper the agent starts for part of a task. It works separately and reports back, so the main conversation stays short.'],
    ['Worktree', 'A git feature: a second working copy of the same repository in another folder, so parallel tasks don\u2019t overwrite each other\u2019s files.'],
    ['Sandbox', 'A boundary around what the agent can read, change or reach on the network. How strong it is depends on what enforces it.'],
    ['Approval', 'The agent stops and asks before it edits a file or runs a command. Each tool lets you choose how often it asks.']
  ];

  // For one tool and one "runs on" value: the options at the earliest level that tool has there.
  function earliest(tool, runsOn) {
    var options = allOptions(tool).filter(function (o) { return o.runsOn === runsOn; });
    if (!options.length) return [];
    var best = Math.min.apply(null, options.map(function (o) { return LEVELS[o.level].rank; }));
    return options.filter(function (o) { return LEVELS[o.level].rank === best; });
  }

  function renderHome(app, tools) {
    app.textContent = '';
    app.appendChild(topBar(false));
    app.appendChild(el('header', {}, [
      el('h1', { text: 'Coding agents: where to start' }),
      el('p', { text: 'A short guide for someone who can code but is new to coding agents. Decide where the code should run, pick a tool, then open that tool\u2019s page for a first way of working.' })
    ]));

    app.appendChild(el('h2', { text: '1. Where should the code run?' }));
    app.appendChild(el('p', { class: 'sub', text: 'This answers one question: where the agent runs commands and edits files. Under each answer are the options every tool suggests trying first.' }));
    app.appendChild(el('div', { class: 'starts' }, QUESTIONS.map(function (question) {
      var items = [];
      tools.forEach(function (tool) {
        earliest(tool, question.runsOn).forEach(function (option) {
          items.push(el('li', {}, [
            el('span', { class: 'tool', text: tool.name + ': ' }),
            link(tool.page + '#' + option.id, option.group + ', ' + option.name),
            el('div', { class: 'row' }, [levelTag(option.level), runsOnTag(tool, option.runsOn)])
          ]));
        });
      });
      return el('div', { class: 'start' }, [
        el('p', { class: 'q', text: question.q }),
        el('p', { class: 'a', text: question.a }),
        items.length ? el('ul', {}, items) : el('p', { class: 'why', text: 'No tool in this guide lists an option here yet.' })
      ]);
    })));
    app.appendChild(el('div', { class: 'note', style: 'margin-top:10px' }, [
      el('p', { text: 'A vendor\u2019s cloud means that vendor\u2019s own service. Two vendors\u2019 clouds do not work the same way: each tool\u2019s page says what its cloud can reach and how the work comes back.' }),
      el('p', { text: MODEL_NOTE }),
      el('p', { text: LEVEL_NOTE })
    ]));

    app.appendChild(el('h2', { text: '2. Pick a tool' }));
    app.appendChild(el('p', { class: 'sub', text: 'Each tool has its own page with every option, described in that vendor\u2019s own terms. Tools are listed alphabetically.' }));
    app.appendChild(el('div', { class: 'starts' }, tools.map(function (tool) {
      var options = allOptions(tool);
      var tags = Object.keys(RUNS_ON).filter(function (runsOn) {
        return options.some(function (o) { return o.runsOn === runsOn; });
      }).map(function (runsOn) { return runsOnTag(tool, runsOn); });
      return el('div', { class: 'start' }, [
        el('p', { class: 'q', text: tool.vendor }),
        el('p', { class: 'a' }, link(tool.page, tool.name)),
        el('p', { class: 'why', text: options.length + ' options, checked ' + date(tool.checked) + '. Its options run on:' }),
        el('div', { class: 'row' }, tags)
      ]);
    })));

    app.appendChild(el('h2', { text: '3. Words you will meet' }));
    app.appendChild(el('p', { class: 'sub', text: 'General meanings. Each vendor uses its own names, which the tool pages give.' }));
    app.appendChild(wordList(WORDS));

    app.appendChild(el('h2', { text: '4. Later: running several agents' }));
    app.appendChild(el('p', { class: 'sub', text: 'Not needed to start. Once you have several sessions going, it gets hard to see which one is waiting for you.' }));
    app.appendChild(el('div', { class: 'note' }, el('p', {}, [
      link(TERMINALS_PAGE, 'Running several agents'),
      ' lists terminals built for that. They are not coding agents: you run one of the tools above inside them.'
    ])));

    app.appendChild(footer([
      'Every entry was checked against the vendor\u2019s official documentation and links to the page it came from. These products change quickly, so check the date on each entry.'
    ]));
  }

  /* ---------- tool page ---------- */

  function optionLeaf(tool, option) {
    var leaf = el('li', { class: 'leaf', id: option.id }, [
      el('div', { class: 'row' }, [el('b', { text: option.name }), levelTag(option.level), runsOnTag(tool, option.runsOn)]),
      el('p', {}, rich(option.useWhen))
    ]);

    var facts = factList(FIELDS, option.details);
    if (facts.childNodes.length) leaf.appendChild(facts);
    unverifiedNotes(option.unverified).forEach(function (note) { leaf.appendChild(note); });
    leaf.appendChild(sourceLine(option));
    return leaf;
  }

  function renderTool(app, tool) {
    var byId = {};
    allOptions(tool).forEach(function (o) { byId[o.id] = o; });

    app.textContent = '';
    app.appendChild(topBar(true));
    app.appendChild(el('header', {}, [
      el('h1', { text: tool.name + ' options tree' }),
      el('p', { text: tool.summary + ' Pick a starting point first. The full tree is below for when you outgrow it.' })
    ]));

    app.appendChild(el('h2', { text: '1. Pick a starting point' }));
    app.appendChild(el('p', { class: 'sub', text: 'Find the line that matches where your code lives. Each is a single session: one conversation, one task at a time.' }));
    app.appendChild(el('div', { class: 'starts' }, tool.startingPoints.map(function (start) {
      var option = byId[start.option];
      return el('div', { class: 'start' }, [
        el('p', { class: 'q', text: start.situation }),
        el('p', { class: 'a' }, link('#' + option.id, option.name)),
        el('p', { class: 'why' }, rich(start.why)),
        runsOnTag(tool, option.runsOn)
      ]);
    })));

    app.appendChild(el('h2', { text: '2. ' + tool.habits.length + ' habits for the first week' }));
    app.appendChild(el('p', { class: 'sub', text: 'These matter more than which option you picked.' }));
    app.appendChild(el('ol', { class: 'habits' }, tool.habits.map(function (habit) {
      return el('li', {}, [el('b', { text: habit.title }), ' ', rich(habit.text), ' ', link(habit.source, 'Source')]);
    })));

    app.appendChild(el('h2', { text: '3. The full tree' }));
    app.appendChild(el('p', { class: 'sub', text: 'Every option, grouped by where you drive it from. Each one says when it is worth using, then what it needs and does in ' + tool.vendor + '\u2019s own terms. Tap a group\u2019s name to fold it.' }));
    var used = Object.keys(RUNS_ON).filter(function (runsOn) { return allOptions(tool).some(function (o) { return o.runsOn === runsOn; }); });
    app.appendChild(el('div', { class: 'legend', 'aria-label': 'Legend' },
      Object.keys(LEVELS).map(levelTag).concat(used.map(function (runsOn) { return runsOnTag(tool, runsOn); }))));
    app.appendChild(el('div', { class: 'note' }, [
      el('p', { text: LEVEL_NOTE }),
      el('p', { text: 'The coloured tag says only where the agent runs commands and edits files. ' + MODEL_NOTE })
    ]));

    var tree = el('div', { class: 'tree' });
    tool.groups.forEach(function (group) {
      tree.appendChild(el('details', { class: 'branch', open: '' }, [
        el('summary', {}, [group.name, el('small', { text: group.note })]),
        el('ul', {}, group.options.map(function (option) { return optionLeaf(tool, option); }))
      ]));
    });
    if (tool.safety) {
      tree.appendChild(el('details', { class: 'branch', open: '', id: 'safety' }, [
        el('summary', {}, ['Safety boundary, an open choice', el('small', { text: tool.safety.note })]),
        el('ul', {}, tool.safety.options.map(function (option) {
          return el('li', { class: 'leaf' }, [
            el('div', { class: 'row' }, el('b', { text: option.name })),
            el('p', {}, rich(option.text)),
            el('div', { class: 'src' }, ['Source: ', sourceLink(option.source), '. Checked ' + date(tool.safety.checked) + '.'])
          ]);
        }))
      ]));
    }
    app.appendChild(tree);
    app.appendChild(el('div', { class: 'note' }, el('p', {}, [
      'Running several sessions at once? ',
      link(ROOT + TERMINALS_PAGE, 'Running several agents'),
      ' lists terminals that show which one is waiting for you. They work alongside ' + tool.name + ' and are not part of it.'
    ])));

    app.appendChild(footer([
      el('span', {}, ['Checked against the ', link(tool.docs, tool.name + ' documentation'), ' on ' + date(tool.checked) + '. Anything marked unverified could not be confirmed there.'])
    ].concat(tool.notes || [])));

    if (location.hash.length > 1) {
      var target = document.getElementById(location.hash.slice(1));
      if (target) target.scrollIntoView();
    }
  }

  /* ---------- terminals page ---------- */

  function renderTerminals(app, page) {
    app.textContent = '';
    app.appendChild(topBar(true));
    app.appendChild(el('header', {}, [
      el('h1', { text: page.title }),
      el('p', { text: page.summary })
    ]));

    app.appendChild(el('h2', { text: '1. Do you need this yet?' }));
    app.appendChild(el('div', { class: 'note' }, page.intro.map(function (line) {
      return el('p', { text: line });
    })));

    app.appendChild(el('h2', { text: '2. The terminals' }));
    app.appendChild(el('p', { class: 'sub', text: 'Listed alphabetically, each described from its own documentation. The list does not recommend one.' }));
    var tree = el('div', { class: 'tree' });
    page.tools.forEach(function (tool) {
      var leaf = el('li', { class: 'leaf' }, [el('p', {}, rich(tool.what)), factList(TERMINAL_FIELDS, tool.details)]);
      unverifiedNotes(tool.unverified).forEach(function (note) { leaf.appendChild(note); });
      leaf.appendChild(sourceLine(tool));
      tree.appendChild(el('details', { class: 'branch', open: '', id: tool.id }, [
        el('summary', {}, [tool.name, el('small', { text: 'Made by ' + tool.maker })]),
        el('ul', {}, leaf)
      ]));
    });
    app.appendChild(tree);

    app.appendChild(el('h2', { text: '3. Words you will meet' }));
    app.appendChild(wordList(page.words));

    app.appendChild(footer([
      'Every entry was checked against the tool\u2019s own documentation on ' + date(page.checked) + ' and links to the pages it came from. Anything marked unverified could not be confirmed there.'
    ].concat(page.notes || []), TERMINALS_DISCLAIMER));

    if (location.hash.length > 1) {
      var target = document.getElementById(location.hash.slice(1));
      if (target) target.scrollIntoView();
    }
  }

  /* ---------- entry points ---------- */

  window.Guide = {
    home: function () {
      var app = document.getElementById('app');
      loadTools().then(function (tools) {
        tools.sort(function (a, b) { return a.name.localeCompare(b.name); });
        renderHome(app, tools);
      }).catch(function (err) { fail(app, err); });
    },
    terminals: function () {
      var app = document.getElementById('app');
      getJSON('data/terminals.json').then(function (page) {
        page.tools.sort(function (a, b) { return a.name.localeCompare(b.name); });
        renderTerminals(app, page);
      }).catch(function (err) { fail(app, err); });
    },
    tool: function () {
      var app = document.getElementById('app');
      var id = app.getAttribute('data-tool');
      loadTools().then(function (tools) {
        var tool = tools.filter(function (t) { return t.id === id; })[0];
        if (!tool) throw new Error('unknown tool: ' + id);
        renderTool(app, tool);
      }).catch(function (err) { fail(app, err); });
    }
  };
})();
