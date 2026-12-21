import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
    allowedReleases,
    cargoRange,
    checkMatrix,
    declaredReleases,
    laravelReleases,
    targetOf,
    type Inputs,
} from '../src/compatibility.ts';
import { goFixture, rustFixture } from '../src/fixture.ts';
import { ok, registriesOf } from './support.ts';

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
        renderers: ['react'],
        version: undefined,
        mode: 'plugin',
        engines: ['sqlite', 'postgres', 'mysql', 'mariadb'],
    });
    assert.deepEqual(targetOf(go).renderers, ['react']);
    assert.equal(targetOf(go).id, 'link-checker');
});

test("an input that isn't a name is refused before it reaches a fixture", () => {
    const refused: Partial<Inputs>[] = [
        { language: 'php' },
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
        { renderers: 'vue' },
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
    assert.throws(() => targetOf({ ...rust, mode: 'widget' }), /`mode` is one of plugin, theme, icon-set, kit/);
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
    assert.deepEqual(await checkMatrix(crates, 'rust', '^0.4.0'), [
        { halogen: '0.4.0', laravel: '0.4.0' },
        { halogen: '0.4.0', laravel: '0.4.2' },
        { halogen: '0.4.1', laravel: '0.4.1' },
        { halogen: '0.4.1', laravel: '0.4.2' },
    ]);
    assert.deepEqual(await checkMatrix(crates, 'rust', '^0.4.0', { halogen: '0.4.1', laravel: '0.4.1' }), [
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
