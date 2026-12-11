import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { blogExcerpt, blogText, sanitizeBlogHtml } from './blog-html';
import { checkBlog, cleanTags } from './blog-rules';

describe('sanitizeBlogHtml', () => {
  it('keeps formatting, lists and headings', () => {
    const html = '<h2>Title</h2><p>Some <strong>bold</strong> and <em>italic</em></p><ul><li>one</li></ul>';
    assert.equal(sanitizeBlogHtml(html), html);
  });

  it('removes scripts, handlers, styles and everything inside script tags', () => {
    assert.equal(
      sanitizeBlogHtml('<p onclick="x()" style="color:red">Hi</p><script>alert(1)</script><style>p{}</style>after'),
      '<p>Hi</p>after'
    );
  });

  it('removes images, video and embeds', () => {
    assert.equal(sanitizeBlogHtml('<p>a</p><img src="https://x.test/a.png"><video src="https://x.test/a.mp4"></video>'), '<p>a</p>');
    assert.equal(sanitizeBlogHtml('<iframe src="https://www.youtube-nocookie.com/embed/abc">hidden</iframe>text'), 'text');
  });

  it('only allows http(s) and mailto links, and opens them safely', () => {
    assert.equal(sanitizeBlogHtml('<a href="javascript:alert(1)">bad</a>'), 'bad');
    assert.equal(sanitizeBlogHtml('<a href="  JaVa\tscript:alert(1)">bad</a>'), 'bad');
    assert.equal(sanitizeBlogHtml('<a href="data:text/html,hi">bad</a>'), 'bad');
    const out = sanitizeBlogHtml('<a href="https://example.com/?a=1&b=2" onclick="x()">ok</a>');
    assert.equal(out, '<a href="https://example.com/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer nofollow">ok</a>');
  });

  it('turns the browser font sizes into size classes and drops other styling', () => {
    assert.equal(sanitizeBlogHtml('<font size="6">Big</font>'), '<span class="fs-huge">Big</span>');
    assert.equal(sanitizeBlogHtml('<font size="3" color="red">Normal</font>'), '<span>Normal</span>');
    assert.equal(sanitizeBlogHtml('<span class="fs-large evil" style="x:y">Hi</span>'), '<span class="fs-large">Hi</span>');
  });

  it('renames the old tags the browser writes', () => {
    assert.equal(sanitizeBlogHtml('<b>a</b><i>b</i><strike>c</strike><div>d</div>'), '<strong>a</strong><em>b</em><s>c</s><p>d</p>');
  });

  it('keeps the text of tags it does not know, and escapes stray markup', () => {
    assert.equal(sanitizeBlogHtml('<section><p>kept</p></section>'), '<p>kept</p>');
    assert.equal(sanitizeBlogHtml('1 < 2 & 3 > 2'), '1 &lt; 2 &amp; 3 &gt; 2');
    // A non-breaking space comes back as the character itself.
    assert.equal(sanitizeBlogHtml('<p>Tom &amp; Jerry&nbsp;now</p>'), '<p>Tom &amp; Jerry\u00a0now</p>');
    // A tag cut off at the end of the input is dropped, as a browser would.
    assert.equal(sanitizeBlogHtml('<p>unfinished <b'), '<p>unfinished </p>');
  });

  it('balances tags', () => {
    assert.equal(sanitizeBlogHtml('<p><strong>open'), '<p><strong>open</strong></p>');
    // As a browser reads it, a stray </p> is an empty paragraph; a stray </strong> is nothing.
    assert.equal(sanitizeBlogHtml('stray</p></strong>text'), 'stray<p></p>text');
  });

  it('cannot be tricked by nesting or comments', () => {
    // Whatever is left of a broken tag is plain, escaped text: it can never become a tag.
    assert.doesNotMatch(sanitizeBlogHtml('<scr<script>ipt>alert(1)</scr</script>ipt>'), /<(?!\/?(p|strong)\b)/);
    assert.equal(sanitizeBlogHtml('a<!-- <script>alert(1)</script> -->b'), 'ab');
    assert.doesNotMatch(sanitizeBlogHtml('<p title="x" onmouseover="alert(1)">hover</p>'), /onmouse|title/);
  });
});

describe('sanitizeBlogHtml against known attacks', () => {
  const attacks = [
    '<svg><p><style><a title="</style><img src onerror=alert(1)>">',
    '<math><mi//xlink:href="data:x,<script>alert(1)</script>">',
    '<img src=x onerror=alert(1)//',
    '<a href="&#106;avascript:alert(1)">x</a>',
    '<a href="jav&#x09;ascript:alert(1)">x</a>',
    '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
    '<p style="background:url(javascript:alert(1))">x</p>',
    '<form action="javascript:alert(1)"><input></form><button onclick=alert(1)>x</button>',
    '<<script>script>alert(1)<</script>/script>',
    '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  ];
  for (const attack of attacks) {
    it(`leaves nothing executable in ${attack.slice(0, 40)}`, () => {
      const out = sanitizeBlogHtml(attack);
      assert.doesNotMatch(out, /<(?!\/?(p|a|span|strong)\b)/i, out);
      assert.doesNotMatch(out, /\son\w+\s*=|javascript:|<script|<img|srcdoc|style=/i, out);
    });
  }
});

describe('line spacing', () => {
  it('keeps the spacing class on blocks and drops anything else', () => {
    assert.equal(sanitizeBlogHtml('<p class="ls-loose evil" style="x:y">Hi</p>'), '<p class="ls-loose">Hi</p>');
    assert.equal(sanitizeBlogHtml('<h2 class="ls-tight">T</h2><ul><li class="ls-relaxed">a</li></ul>'), '<h2 class="ls-tight">T</h2><ul><li class="ls-relaxed">a</li></ul>');
    assert.equal(sanitizeBlogHtml('<p class="nope">Hi</p>'), '<p>Hi</p>');
  });
});

describe('blogText', () => {
  it('reads plain text with spaces between blocks and decodes entities', () => {
    assert.equal(blogText('<h2>One</h2><p>Two &amp; three</p>'), 'One Two & three');
  });

  it('shortens long text for the feed', () => {
    assert.ok(blogExcerpt(`<p>${'word '.repeat(100)}</p>`, 40).endsWith('…'));
  });
});

describe('checkBlog', () => {
  const ok = { title: 'A fine title', html: '<p>Some words that are long enough.</p>', tags: ['tips'] };

  it('accepts a good blog and returns it cleaned', () => {
    const r = checkBlog({ ...ok, html: `${ok.html}<script>x</script>`, level: 4, pathName: ' Security ' });
    assert.ok(r.ok);
    if (r.ok) {
      assert.equal(r.value.html, ok.html);
      assert.equal(r.value.pathName, 'Security');
      assert.equal(r.value.level, 4);
      assert.deepEqual(r.value.tags, ['Tips']);
    }
  });

  it('says what is wrong', () => {
    assert.ok(!checkBlog({ ...ok, title: 'Hi' }).ok);
    assert.ok(!checkBlog({ ...ok, html: '<p>short</p>' }).ok);
    assert.ok(!checkBlog({ ...ok, html: `<p>${'x'.repeat(10001)}</p>` }).ok);
    assert.ok(!checkBlog(null).ok);
  });

  it('tidies labels', () => {
    assert.deepEqual(cleanTags(['#cloud', 'Cloud', '  devops  ops ']), ['Cloud', 'Devops ops']);
    assert.equal(cleanTags('nope'), null);
  });
});
