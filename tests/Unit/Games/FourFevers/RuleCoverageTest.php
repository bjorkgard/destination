<?php

use App\Games\FourFevers\Role;
use Symfony\Component\Finder\Finder;

// These need the clock and the bots of T57. A rule leaves the list when it gets its test.
const RULES_OF_T57 = ['R12.8', 'R13.5', 'R13.6'];

test('every numbered rule is named by a test, except those that belong to T57', function () {
    preg_match_all('/\*\*(R\d+\.\d+)\b/', file_get_contents(__DIR__.'/../../../../app/Games/FourFevers/docs/rules.md'), $rules);

    $tested = [];

    foreach (glob(__DIR__.'/*Test.php') as $file) {
        preg_match_all('/^test\(\'((?:R\d+\.\d+ )+)/m', file_get_contents($file), $names);
        array_push($tested, ...explode(' ', implode('', $names[1])));
    }

    expect($rules[1])->toHaveCount(82)
        ->and(array_values(array_diff($rules[1], $tested)))->toBe(RULES_OF_T57);
});

test('no file of the module but Role and Roles names a role', function () {
    // "OperationsExpert", "operations-expert" and "Operations Expert" are all the same name.
    $names = array_map(fn (Role $role) => str_replace('-', '[- ]?', $role->value), Role::cases());
    $files = Finder::create()->files()->in(__DIR__.'/../../../../app/Games/FourFevers')->name('*.php')->notName(['Role.php', 'Roles.php'])
        ->contains('/'.implode('|', $names).'/i');

    expect(array_keys(iterator_to_array($files)))->toBe([]);
});
