<?php

use App\Enums\GameStage;
use App\Games\GameFolder;
use App\Games\GameRegistry;
use Dom\HTMLDocument;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

/**
 * The documents of released games, and of games that the owner has taken back.
 *
 * @return list<string> From the root of the repository.
 */
function presentedGameDocuments(): array
{
    return array_map(fn (string $file) => 'docs/games/'.basename($file), glob(base_path('docs/games/*.md')));
}

/**
 * The documents that wait in the module of their game until it is released.
 *
 * @return list<string> From the root of the repository.
 */
function waitingGameDocuments(): array
{
    $paths = array_map(
        fn ($manifest) => 'app/Games/'.GameFolder::of($manifest::class)."/docs/{$manifest->slug()}.md",
        app(GameRegistry::class)->manifests(),
    );

    return array_values(array_filter($paths, fn (string $path) => is_file(base_path($path))));
}

/**
 * The document as HTML, so that code blocks hold no links or headings.
 */
function renderedDocument(string $file): HTMLDocument
{
    return HTMLDocument::createFromString(Str::markdown(File::get($file)), LIBXML_NOERROR, 'UTF-8');
}

/**
 * The address of every link and picture in the document that leads to this repository.
 *
 * @return list<string>
 */
function relativeTargets(string $file): array
{
    $document = renderedDocument($file);
    $targets = [];

    foreach (['href', 'src'] as $attribute) {
        foreach ($document->querySelectorAll("[{$attribute}]") as $element) {
            $targets[] = $element->getAttribute($attribute);
        }
    }

    foreach ($document->querySelectorAll('[srcset]') as $element) {
        foreach (explode(',', $element->getAttribute('srcset')) as $candidate) {
            $targets[] = Str::before(trim($candidate), ' ');
        }
    }

    return array_values(array_filter($targets, fn (string $target) => ! preg_match('~^([a-z][a-z0-9+.-]*:|//)~i', $target)));
}

/**
 * The anchors that GitHub gives the headings of the document. A repeated heading gets a number.
 *
 * @return list<string>
 */
function headingAnchors(string $file): array
{
    $anchors = [];
    $repeats = [];

    foreach (renderedDocument($file)->querySelectorAll('h1, h2, h3, h4, h5, h6') as $heading) {
        $text = preg_replace('/[^\p{L}\p{M}\p{N}\p{Pc} -]/u', '', mb_strtolower(trim($heading->textContent)));
        $anchor = str_replace(' ', '-', $text);
        $repeats[$anchor] = ($repeats[$anchor] ?? -1) + 1;
        $anchors[] = $repeats[$anchor] === 0 ? $anchor : "{$anchor}-{$repeats[$anchor]}";
    }

    return $anchors;
}

function leadsSomewhere(string $file, string $target): bool
{
    [$path, $anchor] = [...explode('#', rawurldecode($target), 2), null];
    $linked = $path === '' ? $file : realpath(dirname($file).'/'.$path);

    return $linked !== false
        && str_starts_with($linked, base_path().'/')
        && ($anchor === null || ! str_ends_with($linked, '.md') || in_array($anchor, headingAnchors($linked), true));
}

it('leads somewhere with every link and picture in the README and the game documents', function () {
    $broken = [];

    foreach (['README.md', ...presentedGameDocuments(), ...waitingGameDocuments()] as $path) {
        foreach (relativeTargets(base_path($path)) as $target) {
            if (! leadsSomewhere(base_path($path), $target)) {
                $broken[] = "{$path}: {$target}";
            }
        }
    }

    expect($broken)->toBe([]);
});

it('starts every game document with a link back to the README', function () {
    $documents = [...presentedGameDocuments(), ...waitingGameDocuments()];

    expect($documents)->not->toBeEmpty();
    foreach ($documents as $path) {
        $toRoot = str_repeat('../', substr_count($path, '/'));

        expect(File::lines(base_path($path))->first())->toBe("[Go back]({$toRoot}README.md)", $path);
    }
});

it('links from the README to every document in docs/games and to none that waits', function () {
    expect(array_diff(presentedGameDocuments(), relativeTargets(base_path('README.md'))))->toBe([])
        // The whole text, since a full address to GitHub would name the game too.
        ->and(array_filter(waitingGameDocuments(), fn (string $path) => str_contains(File::get(base_path('README.md')), $path)))->toBe([]);
});

it('has the document of every released game in docs/games', function () {
    $missing = [];

    foreach (app(GameRegistry::class)->manifests() as $manifest) {
        if ($manifest->stage() === GameStage::Released && ! in_array("docs/games/{$manifest->slug()}.md", presentedGameDocuments(), true)) {
            $missing[] = $manifest->slug();
        }
    }

    expect($missing)->toBe([]);
});
