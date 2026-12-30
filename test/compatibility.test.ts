import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
    allowedReleases,
    cargoRange,
    checkMatrix,
    databaseOf,
    declaredReleases,
    laravelReleases,
    renderersOn,
    targetOf,
    skeletonOf,
    type Inputs,
} from '../src/compatibility.ts';
import { goFixture, phpFixture, rustFixture } from '../src/fixture.ts';
import { ok, packagist, registriesOf } from './support.ts';

const HALOGEN = 'https://index.crates.io/ha/lo/halogen';
const TAGS = 'https://pkg.go.dev/v1/versions/halogenhq.dev/halogen';
// What the stubs of make:halogen-plugin pass.
const rust = {
    language: 'rust',
    package: 'halogen-link-checker',
    plugin: 'halogen_link_checker::LinkChecker',
    renderers: '',
    version: '',
};
const go = {
    language: 'go',
    package: 'github.com/acme/halogen-link-checker/go',
    plugin: 'linkchecker.New',
    renderers: 'react',
    version: '',
};

const php = {
    language: 'php',
    package: 'acme/halogen-link-checker',
    plugin: 'Acme\\LinkChecker\\LinkChecker::make',
    renderers: '',
    version: '',
};
const skeleton = {
    require: { php: '^8.4', 'laravel/framework': '^13.8' },
    'require-dev': { 'phpunit/phpunit': '^12.5' },
    config: { 'sort-packages': true },
};

function releases(...versions: [string, boolean?][]) {
    const lines = versions.map(([vers, yanked = false]) => JSON.stringify({ vers, yanked, deps: [] }));
    return registriesOf({ [HALOGEN]: ok(lines.join('\n')) });
}

test("the stubs' inputs are read, and no renderer means every one", () => {
    assert.deepEqual(targetOf(rust), {
        language: 'rust',
        name: 'halogen-link-checker',
        id: 'link-checker',
        plugin: 'halogen_link_checker::LinkChecker',
        renderers: ['react', 'vue', 'svelte'],
        version: undefined,
        mode: 'plugin',
        engines: ['sqlite', 'postgres', 'mysql', 'mariadb'],
    });
    assert.deepEqual(targetOf(go).renderers, ['react']);
    assert.equal(targetOf(go).id, 'link-checker');
});

test("an input that isn't a name is refused before it reaches a fixture", () => {
    const refused: Partial<Inputs>[] = [
        { language: 'python' },
        { package: 'halogen-x" }\n[patch.crates-io]' },
        { package: '../x' },
        { plugin: 'a::B; fn main() {}' },
        { plugin: 'a::B<C>' },
        { plugin: 'a::B[b::User]' },
        { plugin: 'a::B[a::User, a::Other]' },
        { plugin: 'a::B[User]' },
        { plugin: 'a::B\n' },
        { plugin: 'LinkChecker' },
        { version: '*' },
        { version: '1.0.0"' },
        { renderers: 'solid' },
    ];
    for (const inputs of refused) {
        assert.throws(() => targetOf({ ...rust, ...inputs }), /^Error: `/, JSON.stringify(inputs));
    }
    for (const inputs of [
        { package: 'x\nreplace a => b' },
        { plugin: 'x.New()' },
        { plugin: 'x.new' },
        { plugin: 'x.New[x.user]' },
        { plugin: 'x.New[x.User]()' },
        { plugin: 'x.New[x.User, x.User]' },
        { plugin: 'x.New[struct{}]' },
        { plugin: 'x.New[models.User]' },
    ]) {
        assert.throws(() => targetOf({ ...go, ...inputs }), /^Error: `/, JSON.stringify(inputs));
    }
});

test('a PHP input is a class and a static method, over a model of the same vendor', () => {
    const plugin = `${php.plugin}[Acme\\Testing\\CheckUser]`;
    assert.equal(targetOf({ ...php, plugin }).id, 'acme-halogen-link-checker');
    for (const inputs of [
        { package: 'halogen-link-checker' },
        { package: 'acme/../x' },
        { package: 'acme/x"' },
        { plugin: 'LinkChecker::make' },
        { plugin: '\\Acme\\LinkChecker::make' },
        { plugin: 'Acme\\LinkChecker' },
        { plugin: 'Acme\\LinkChecker::make()' },
        { plugin: 'Acme\\LinkChecker::make[App\\Models\\User]' },
        { plugin: "Acme\\X::make'; exit" },
        { plugin: 'Acme\\X::make\n' },
        { version: '^0.2' },
    ]) {
        assert.throws(() => targetOf({ ...php, ...inputs }), /^Error: `/, JSON.stringify(inputs));
    }
});

test('Composer says which releases a PHP constraint allows, without a prerelease', async () => {
    const registries = registriesOf(
        packagist(
            'halogen/halogen',
            ...['v0.10.0', 'v0.8.0', 'v0.7.1', 'v0.7.0', 'v0.6.1', 'v0.6.0', 'v0.6.0-beta.1'].map((version) => ({
                version,
            })),
        ),
    );
    const allowed = (constraint: string) => allowedReleases(registries, 'php', constraint);
    assert.deepEqual(await allowed('^0.6'), ['0.6.0', '0.6.1']);
    assert.deepEqual(await allowed('~0.6.0 || 0.7.*'), ['0.6.0', '0.6.1', '0.7.0', '0.7.1']);
    assert.deepEqual(await allowed('>=0.7.1 <0.11,!=0.8.0'), ['0.7.1', '0.10.0']);
    assert.deepEqual(await allowed('^0.6@beta'), ['0.6.0', '0.6.1']);
    await assert.rejects(allowed('^0.9'), /Packagist has no Halogen release that `\^0\.9` allows yet/);
    await assert.rejects(allowed('latest || or'), /Composer can't read the constraint/);
    await assert.rejects(allowedReleases(registriesOf(), 'php', '^0.6'), /allows yet/);
});

test('a PHP release runs on the least Laravel it allows and the newest of each major', async () => {
    const registries = registriesOf({
        ...packagist('halogen/halogen', { version: 'v0.6.0', require: { 'laravel/framework': '^13.47 || ^14.0' } }),
        ...packagist(
            'laravel/framework',
            ...['v15.0.0', 'v14.1.0', 'v14.0.0', 'v13.48.0', 'v13.47.0', 'v13.46.0'].map((version) => ({ version })),
        ),
        ...packagist(
            'laravel/laravel',
            { version: 'v14.0.0', require: { 'laravel/framework': '^14.0' } },
            { version: 'v13.2.0', require: { 'laravel/framework': '^13.8' } },
            { version: 'v13.1.0' },
        ),
    });
    assert.deepEqual(await laravelReleases(registries, 'php', '0.6.0'), ['13.47.0', '13.48.0', '14.1.0']);
    assert.equal(await skeletonOf(registries, '13.47.0'), '13.2.0');
    assert.equal(await skeletonOf(registries, '14.1.0'), '14.0.0');
    await assert.rejects(skeletonOf(registries, '12.0.0'), /has no laravel\/laravel for Laravel 12\.0\.0/);
});

test("a PHP fixture is Laravel's skeleton with the package, Halogen and Laravel pinned", () => {
    const local = phpFixture(targetOf(php), '0.6.0', '13.47.0', '../plugin/php', skeleton);
    const manifest = JSON.parse(local.get('composer.json') ?? '') as typeof skeleton & { repositories: unknown[] };
    assert.deepEqual(manifest.require, {
        php: '^8.4',
        'laravel/framework': '13.47.0',
        'halogen/halogen': '0.6.0',
        'acme/halogen-link-checker': 'dev-checkout',
    });
    assert.equal(manifest.repositories.length, 1);
    const provider = local.get('app/Providers/ReactPanelProvider.php') ?? '';
    assert.match(provider, /->renderer\(\\Halogen\\React\\React::class\)/);
    assert.match(provider, /->plugins\(\[\\Acme\\LinkChecker\\LinkChecker::make\(\)\]\)/);
    assert.match(local.get('routes/console.php') ?? '', /'check:publish-migrations'/);
    assert.match(local.get('bootstrap/providers.php') ?? '', /^ {4}App\\Providers\\ReactPanelProvider::class,$/m);
    const conformance = local.get('tests/Feature/ReactConformanceTest.php') ?? '';
    assert.match(conformance, /\['acme-halogen-link-checker', 'link-checker'\]/);
    assert.match(local.get('tests/Feature/ReactPagesTest.php') ?? '', /User::factory\(\)->create\(\)\);/);

    const plugin = `${php.plugin}[Acme\\LinkChecker\\CheckUser]`;
    const own = phpFixture(targetOf({ ...php, plugin, version: '0.2.0' }), '0.6.0', '13.47.0', undefined, skeleton);
    assert.match(own.get('composer.json') ?? '', /"acme\/halogen-link-checker": "0\.2\.0"/);
    assert.match(own.get('.env') ?? '', /^AUTH_MODEL=Acme\\LinkChecker\\CheckUser$/m);
    assert.match(own.get('tests/Feature/ReactPagesTest.php') ?? '', /actingAs\(new \\Acme\\LinkChecker\\CheckUser\);/);
});

test('a package that sets up the panel is checked by its method over the panel', () => {
    const input = { ...php, plugin: 'Acme\\LinkChecker\\CheckPanel::on', mode: 'panel' };
    const files = phpFixture(targetOf(input), '0.6.0', '13.47.0', '../plugin', skeleton);
    const provider = files.get('app/Providers/ReactPanelProvider.php') ?? '';
    assert.match(provider, /\$panel = \\Acme\\LinkChecker\\CheckPanel::on\(\$panel\);/);
    assert.ok(files.has('tests/Feature/ReactPagesTest.php'));
    assert.equal(files.has('tests/Feature/ReactConformanceTest.php'), false);
    assert.equal(targetOf(input).engines.length, 4);
    assert.throws(() => targetOf({ ...rust, mode: 'panel' }), /for a Composer package alone/);
});

test("a PHP theme's and icon set's fixtures run their own checks", () => {
    const files = (mode: string) => phpFixture(targetOf({ ...php, mode }), '0.6.0', '13.47.0', '../plugin', skeleton);
    const theme = files('theme');
    assert.match(theme.get('tests/Feature/ReactThemeTest.php') ?? '', /assertThemeConforms\(\\Acme.*::make\(\), /);
    assert.equal(theme.has('app/Providers/ReactPanelProvider.php'), false);
    const icons = files('icon-set');
    assert.match(icons.get('tests/Feature/ReactIconSetTest.php') ?? '', /assertIconSetConforms\(/);
    assert.match(icons.get('app/Providers/ReactPanelProvider.php') ?? '', /->iconSet\(\\Acme/);
});

test('Laravel in PHP gets the connection by its name', () => {
    assert.deepEqual(databaseOf('sqlite', ':memory:'), { DB_CONNECTION: 'sqlite', DB_DATABASE: ':memory:' });
    assert.equal(databaseOf('postgres', '').DB_CONNECTION, 'pgsql');
    assert.equal(databaseOf('mariadb', '').DB_CONNECTION, 'mariadb');
});

test("a Cargo requirement means the same as npm's range", () => {
    assert.equal(cargoRange('0.4'), '^0.4');
    assert.equal(cargoRange('^0.4.0'), '^0.4.0');
    assert.equal(cargoRange('>=0.4, <0.6'), '>=0.4 <0.6');
    assert.equal(cargoRange('=0.4.1'), '=0.4.1');
    assert.equal(cargoRange('0.4.*'), '0.4.*');
    assert.throws(() => cargoRange('latest'));
});

test('a crate declares the releases in its range, and a module those from its least', () => {
    const halogen = [
        { version: '0.3.0', published: undefined },
        { version: '0.4.0', published: undefined },
        { version: '0.4.1', published: undefined },
    ];
    assert.deepEqual(declaredReleases('rust', '0.4', halogen), ['0.4.0', '0.4.1']);
    assert.deepEqual(declaredReleases('rust', '>=0.3, <0.4.1', halogen), ['0.3.0', '0.4.0']);
    const modules = [
        { version: 'v0.4.0', published: undefined },
        { version: 'v0.4.2', published: undefined },
    ];
    assert.deepEqual(declaredReleases('go', 'v0.4.1', modules), ['0.4.1', '0.4.2']);
});

test("a crate is checked on each release that it allows and that isn't yanked", async () => {
    const registries = releases(['0.3.0'], ['0.4.1'], ['0.4.0'], ['0.4.2', true], ['0.5.0'], ['0.6.0']);
    assert.deepEqual(await allowedReleases(registries, 'rust', '^0.4.0'), ['0.4.0', '0.4.1']);
    assert.deepEqual(await allowedReleases(registries, 'rust', '>=0.4, <0.6'), ['0.4.0', '0.4.1', '0.5.0']);
});

test('no release to check on is a failure, never a pass', async () => {
    await assert.rejects(allowedReleases(registriesOf(), 'rust', '^0.4.0'), /has no Halogen release that `\^0\.4\.0`/);
    await assert.rejects(allowedReleases(registriesOf(), 'rust', '^0.3.0'), /this check starts at 0\.4\.0/);
});

test('a module is checked on the version that it requires and the tagged ones after it', async () => {
    const pseudo = 'v0.0.0-20261216131028-d7c7015dcf88';
    assert.deepEqual(await allowedReleases(registriesOf(), 'go', pseudo), [pseudo]);
    const items = ['v0.5.0', 'v0.4.2', 'v0.4.1', 'v0.4.0'].map((version) => {
        return { modulePath: 'halogenhq.dev/halogen', version, retracted: version === 'v0.4.2' };
    });
    const tagged = registriesOf({ [TAGS]: ok({ items, total: items.length }) });
    assert.deepEqual(await allowedReleases(tagged, 'go', 'v0.4.0'), ['v0.4.0', 'v0.4.1']);
});

test("a crate's fixture pins Halogen and Laravel, with each engine's driver, and takes the plugin from its checkout or its version", () => {
    const local = rustFixture(targetOf(rust), '0.4.0', '0.4.3', '../plugin/rust');
    const manifest = local.get('Cargo.toml') ?? '';
    assert.match(manifest, /^halogen = \{ version = "=0\.4\.0"/m);
    assert.match(
        manifest,
        /^laravel-rust = \{ version = "=0\.4\.3", .* features = \["database-sqlite", "database-postgres", "database-mysql"\] \}$/m,
    );
    assert.match(local.get('tests/react.rs') ?? '', /app\.with_env\("DATABASE_URL", url\)/);
    assert.match(manifest, /^halogen-react = "=0\.4\.0"$/m);
    assert.match(manifest, /^halogen-link-checker = \{ path = "\.\.\/plugin\/rust" \}$/m);
    assert.match(local.get('tests/react.rs') ?? '', /^type Checked = halogen_link_checker::LinkChecker;$/m);
    const listed = rustFixture(targetOf({ ...rust, version: '0.2.0' }), '0.4.0', '0.4.0', undefined);
    assert.match(listed.get('Cargo.toml') ?? '', /^halogen-link-checker = "=0\.2\.0"$/m);
});

test("a module's fixture does the same", () => {
    const local = goFixture(targetOf(go), 'v0.4.0', 'v0.4.2', '../plugin/go');
    const manifest = local.get('go.mod') ?? '';
    assert.match(manifest, /^\thalogenhq\.dev\/halogen v0\.4\.0$/m);
    assert.match(manifest, /^\tgo\.laravel\.com v0\.4\.2$/m);
    assert.match(manifest, /^\tgithub\.com\/acme\/halogen-link-checker\/go v0\.0\.0$/m);
    assert.match(
        local.get('react/conformance_test.go') ?? '',
        /Drivers: +\[\]db\.Driver\{sqlite\.Driver, postgres\.Driver, mysql\.Driver\}/,
    );
    assert.match(manifest, /^replace github\.com\/acme\/halogen-link-checker\/go => \.\.\/plugin\/go$/m);
    assert.match(local.get('react/conformance_test.go') ?? '', /Plugins\(checked\.New\[user\]\(\)\)/);
    const major = targetOf({ ...go, package: `${go.package}/v2`, version: 'v2.1.0' });
    assert.doesNotMatch(goFixture(major, 'v0.4.0', 'v0.4.0', undefined).get('go.mod') ?? '', /replace/);
    assert.match(goFixture(major, 'v0.4.0', 'v0.4.0', '../plugin').get('go.mod') ?? '', /\/go\/v2 v2\.0\.0$/m);
});

test("a plugin that needs the host's types is checked over its own", () => {
    const fixture = (plugin: string) =>
        rustFixture(targetOf({ ...rust, plugin }), '0.5.0', '0.5.0', '../plugin').get('tests/react.rs') ?? '';
    const kit = fixture('halogen_redirects::check::Checked');
    assert.match(kit, /^type Checked = halogen_redirects::check::Checked;$/m);
    assert.match(kit, /^type User = halogen::testing::FixtureUser;$/m);
    assert.match(kit, /^ {4}halogen::testing::FixtureUser::new\(1, "Ada"\)$/m);
    assert.match(
        fixture('halogen_flags::Flags<halogen_flags::CheckUser>[halogen_flags::CheckUser]'),
        /^type Checked = halogen_flags::Flags<halogen_flags::CheckUser>;$/m,
    );
    assert.throws(() => fixture('halogen_flags::Flags<std::string::String>'), /`plugin` is a path/);
    const crate = fixture('halogen_redirects::check::Checked[halogen_redirects::check::CheckUser]');
    assert.match(crate, /^type Checked = halogen_redirects::check::Checked;$/m);
    assert.match(crate, /^type User = halogen_redirects::check::CheckUser;$/m);
    assert.match(crate, /^ {4}<halogen_redirects::check::CheckUser as Default>::default\(\)$/m);
    assert.match(crate, /assert_plugin_conforms::<User, Renderer>\(Checked::default\(\)\);/);

    const own = goFixture(targetOf(go), 'v0.4.0', 'v0.4.2', '../plugin/go').get('react/conformance_test.go') ?? '';
    assert.match(own, /^type user struct\{ ID int64 \}$/m);
    const over = goFixture(
        targetOf({ ...go, plugin: 'redirects.NewCheck[redirects.CheckUser]' }),
        'v0.4.0',
        'v0.4.0',
        '../plugin/go',
    );
    const module = over.get('react/conformance_test.go') ?? '';
    assert.match(module, /^type user = checked\.CheckUser$/m);
    assert.doesNotMatch(module, /func \(user\)/);
    assert.match(module, /Plugins\(checked\.NewCheck\[user\]\(\)\)/);
});

test("a crate's fixture turns the contract's checks on before 0.8.0, which has no feature for them", () => {
    const manifest = (halogen: string) =>
        rustFixture(targetOf(rust), halogen, '0.7.0', '../plugin/rust').get('Cargo.toml') ?? '';
    assert.match(
        manifest('0.7.0'),
        /^halogen = \{ version = "=0\.7\.0", default-features = false, features = \["contract-checks"\] \}$/m,
    );
    assert.match(manifest('0.8.0'), /^halogen = \{ version = "=0\.8\.0", default-features = false \}$/m);
});

test("a fixture's panel shows the test kit's notifications on a Halogen that has them", () => {
    const rustTest = (halogen: string) =>
        rustFixture(targetOf(rust), halogen, halogen, '../plugin/rust').get('tests/react.rs') ?? '';
    assert.match(rustTest('0.5.0'), /^ {8}\.database_notifications::<halogen::testing::FixtureNotification>\(\)$/m);
    assert.doesNotMatch(rustTest('0.4.0'), /database_notifications/);

    const goTest = (halogen: string) =>
        goFixture(targetOf(go), halogen, 'v0.4.0', '../plugin/go').get('react/conformance_test.go') ?? '';
    for (const halogen of ['v0.0.0-20261218000154-83e5ba9893c9', 'v0.0.0-20261219090000-abcdefabcdef', 'v0.5.0']) {
        assert.match(goTest(halogen), /DatabaseNotifications\(halogentest\.FixtureNotifications\(\)\)\./);
        assert.match(goTest(halogen), /Migrations: halogentest\.FixtureMigrations,/);
    }
    for (const halogen of ['v0.0.0-20261217221847-5f835263aea9', 'v0.4.0']) {
        assert.doesNotMatch(goTest(halogen), /FixtureNotifications|FixtureMigrations/);
    }
});

test('a fixture has each renderer of its Halogen release', () => {
    const tests = (files: Map<string, string>) => [...files.keys()].filter((path) => /test/i.test(path));
    const crate = rustFixture(targetOf(rust), '0.7.0', '0.5.0', '../plugin/rust');
    assert.match(crate.get('Cargo.toml') ?? '', /^halogen-vue = "=0\.7\.0"\nhalogen-svelte = "=0\.7\.0"$/m);
    assert.deepEqual(tests(crate), ['tests/react.rs', 'tests/vue.rs', 'tests/svelte.rs']);
    assert.match(crate.get('tests/vue.rs') ?? '', /^type Renderer = halogen_vue::Vue;$/m);
    assert.match(crate.get('tests/svelte.rs') ?? '', /^type Renderer = halogen_svelte::Svelte;$/m);
    assert.deepEqual(tests(rustFixture(targetOf(rust), '0.6.3', '0.4.0', '../plugin/rust')), ['tests/react.rs']);

    const named = targetOf({ ...go, renderers: 'svelte, vue' });
    const module = goFixture(named, 'v0.7.0', 'v0.5.0', '../plugin/go');
    assert.deepEqual(tests(module), ['vue/conformance_test.go', 'svelte/conformance_test.go']);
    assert.match(module.get('vue/conformance_test.go') ?? '', /^\t"halogenhq\.dev\/halogen\/vue"$/m);
    assert.match(module.get('svelte/conformance_test.go') ?? '', /Renderer\(svelte\.New\(\)\)/);

    const composer = phpFixture(targetOf({ ...php, renderers: 'vue' }), '0.7.0', '13.49.0', '../plugin', skeleton);
    assert.match(composer.get('app/Providers/VuePanelProvider.php') ?? '', /->renderer\(\\Halogen\\Vue\\Vue::class\)/);
    assert.ok(composer.has('tests/Feature/VueConformanceTest.php'));
});

test("a release without the plugin's renderer isn't checked, and none at all is a failure", async () => {
    const line = (vers: string) =>
        JSON.stringify({ vers, yanked: false, deps: [{ name: 'laravel-rust', req: '^0.5.0', kind: 'normal' }] });
    const crates = registriesOf({
        [HALOGEN]: ok([line('0.6.3'), line('0.7.0')].join('\n')),
        'https://index.crates.io/la/ra/laravel-rust': ok(line('0.5.0')),
    });
    const releases = async (requirement: string) =>
        (await checkMatrix(crates, 'rust', requirement, ['vue'])).map(({ halogen }) => halogen);
    assert.deepEqual(await releases('>=0.6, <0.8'), ['0.7.0']);
    await assert.rejects(releases('^0.6.0'), /Halogen 0\.6\.3 has no renderer vue/);
    assert.deepEqual(renderersOn(['react', 'vue'], 'v0.0.0-20261216131028-d7c7015dcf88'), ['react']);
});

test('a plugin and a kit run on the engines asked for, and a theme or an icon set on none', () => {
    assert.deepEqual(targetOf({ ...rust, engines: 'postgres, mariadb' }).engines, ['postgres', 'mariadb']);
    assert.deepEqual(targetOf({ ...rust, mode: 'theme', engines: 'postgres' }).engines, []);
    assert.deepEqual(targetOf({ ...go, mode: 'icon-set' }).engines, []);
    const kit = {
        language: 'go',
        package: 'acme/newsroom-starter',
        plugin: '',
        renderers: '',
        version: '',
        mode: 'kit',
    };
    assert.deepEqual(targetOf(kit).engines.length, 4);
    assert.throws(() => targetOf({ ...rust, engines: 'oracle' }), /`engines` names "oracle"/);
    assert.throws(() => targetOf({ ...rust, mode: 'widget' }), /`mode` is one of plugin, panel, theme, icon-set, kit/);
    assert.throws(() => targetOf({ ...kit, package: 'https://github.com/acme/x' }), /a kit's repository/);
});

test("a theme's fixture checks it against its contract, on each renderer", () => {
    const theme = { ...rust, package: 'harbor-halogen-theme', plugin: 'harbor_halogen_theme::Harbor', mode: 'theme' };
    const rustTheme = rustFixture(targetOf(theme), '0.5.0', '0.5.0', '../plugin');
    assert.match(rustTheme.get('tests/react.rs') ?? '', /assert_theme_conforms::<Checked, Renderer>\(\);/);
    assert.match(rustTheme.get('Cargo.toml') ?? '', /features = \["database-sqlite"\] \}$/m);
    const goTheme = goFixture(
        targetOf({ ...go, plugin: 'harbor.New', mode: 'theme' }),
        'v0.5.0',
        'v0.5.0',
        '../plugin',
    );
    assert.match(
        goTheme.get('react/theme_test.go') ?? '',
        /AssertThemeConforms\(t, checked\.New\(\), react\.New\(\)\)/,
    );
    assert.equal(goTheme.has('react/conformance_test.go'), false);
});

test("an icon set's fixture checks it against the set's rules and in a panel, on each renderer", () => {
    const set = { ...rust, package: 'halogen-phosphor', plugin: 'halogen_phosphor::Phosphor', mode: 'icon-set' };
    const rustSet = rustFixture(targetOf(set), '0.5.0', '0.5.0', '../plugin');
    const test = rustSet.get('tests/react.rs') ?? '';
    assert.match(test, /^type Checked = halogen_phosphor::Phosphor;$/m);
    assert.match(test, /assert_icon_set_conforms::<Checked>\(\);/);
    assert.match(test, /\.icon_set::<Checked>\(\);/);
    assert.doesNotMatch(test, /assert_plugin_conforms/);
    assert.match(rustSet.get('Cargo.toml') ?? '', /features = \["database-sqlite"\] \}$/m);
    const goSet = goFixture(
        targetOf({ ...go, plugin: 'phosphor.New', mode: 'icon-set' }),
        'v0.5.0',
        'v0.5.0',
        '../plugin',
    );
    const module = goSet.get('react/icon_set_test.go') ?? '';
    assert.match(module, /AssertIconSetConforms\(t, checked\.New\(\)\)/);
    assert.match(module, /IconSet\(checked\.New\(\)\)/);
    assert.equal(goSet.has('react/conformance_test.go'), false);
});

test("each Halogen release runs on the Laravel it requires and that minor's newest patch", async () => {
    const line = (vers: string, deps: { name: string; req: string }[] = [], yanked = false) =>
        JSON.stringify({ vers, yanked, deps: deps.map((dep) => ({ ...dep, kind: 'normal' })) });
    const crates = registriesOf({
        [HALOGEN]: ok(
            [
                line('0.4.0', [{ name: 'laravel-rust', req: '^0.4.0' }]),
                line('0.4.1', [{ name: 'laravel-rust', req: '^0.4.1' }]),
            ].join('\n'),
        ),
        'https://index.crates.io/la/ra/laravel-rust': ok(
            [line('0.4.0'), line('0.4.1'), line('0.4.2'), line('0.4.3', [], true), line('0.5.0')].join('\n'),
        ),
    });
    assert.deepEqual(await checkMatrix(crates, 'rust', '^0.4.0', ['react']), [
        { halogen: '0.4.0', laravel: '0.4.0' },
        { halogen: '0.4.0', laravel: '0.4.2' },
        { halogen: '0.4.1', laravel: '0.4.1' },
        { halogen: '0.4.1', laravel: '0.4.2' },
    ]);
    assert.deepEqual(await checkMatrix(crates, 'rust', '^0.4.0', ['react'], { halogen: '0.4.1', laravel: '0.4.1' }), [
        { halogen: '0.4.1', laravel: '0.4.1' },
    ]);

    const items = ['v0.4.0', 'v0.4.1', 'v0.5.0'].map((version) => ({
        modulePath: 'go.laravel.com',
        version,
        retracted: false,
    }));
    const modules = registriesOf({
        'https://proxy.golang.org/halogenhq.dev/halogen/@v/v0.4.0.mod': ok(
            'module halogenhq.dev/halogen\n\nrequire go.laravel.com v0.4.0\n',
        ),
        'https://pkg.go.dev/v1/versions/go.laravel.com': ok({ items, total: items.length }),
    });
    assert.deepEqual(await laravelReleases(modules, 'go', 'v0.4.0'), ['v0.4.0', 'v0.4.1']);
});
