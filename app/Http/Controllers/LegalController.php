<?php

namespace App\Http\Controllers;

use App\Http\PublicPage;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

/**
 * The privacy notice, the terms and the credits. Each is a Markdown file per language in resources/markdown, so that the
 * long texts are read and changed as whole documents, not as hundreds of keys in lang/sv.json.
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

    public function credits(): Response
    {
        return $this->page('credits', __('Credits'));
    }

    private function page(string $document, string $title): Response
    {
        $markdown = File::get(resource_path("markdown/{$document}.".app()->getLocale().'.md'));

        return Inertia::render('legal/show', [
            'title' => $title,
            'content' => Str::markdown($markdown, ['html_input' => 'strip', 'allow_unsafe_links' => false]),
        ])->withViewData(['og' => PublicPage::og($title)]);
    }
}
