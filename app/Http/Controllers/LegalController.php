<?php

namespace App\Http\Controllers;

use App\Games\GameRegistry;
use App\Http\LandingScenes;
use App\Http\PublicPage;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

/**
 * The privacy notice, the terms and the credits. Each is a Markdown file per language in resources/markdown, so that the
 * long texts are read and changed as whole documents, not as hundreds of keys in lang/sv.json. The credits of a picture
 * on the landing page lie with its game.
 */
class LegalController extends Controller
{
    public function privacy(): Response
    {
        return $this->page('privacy', __('Privacy notice'));
    }

    public function terms(): Response
    {
        return $this->page('terms', __('Terms'));
    }

    public function credits(GameRegistry $registry, LandingScenes $landingScenes): Response
    {
        return $this->page('credits', __('Credits'), $landingScenes->credits($registry->publicGames()->pluck('slug'), app()->getLocale()));
    }

    private function page(string $document, string $title, string $appendix = ''): Response
    {
        $markdown = File::get(resource_path("markdown/{$document}.".app()->getLocale().'.md'));

        return Inertia::render('legal/show', [
            'title' => $title,
            'content' => Str::markdown("{$markdown}\n{$appendix}", ['html_input' => 'strip', 'allow_unsafe_links' => false]),
        ])->withViewData(['og' => PublicPage::og($title)]);
    }
}
