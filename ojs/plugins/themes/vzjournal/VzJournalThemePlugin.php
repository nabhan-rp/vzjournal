<?php

declare(strict_types=1);

namespace APP\plugins\themes\vzjournal;

use APP\core\Application;
use APP\template\TemplateManager;
use PKP\core\PKPSessionGuard;
use PKP\plugins\Hook;
use PKP\plugins\ThemePlugin;

/**
 * VZ Journal Modern Academic Theme for OJS 3.6.0.0 (`ojs.journal.vz.gay`).
 *
 * Aligns OJS journal & article presentation with the VZ Library & VZ Science design system:
 * - Plus Jakarta Sans + DM Sans + JetBrains Mono typography
 * - Calibrated Light (#FAFAFA) and Dark (#0B0D11) reading surfaces
 * - Strict 3-Zone VZ Ecosystem Header & Institutional Footer
 * - Modern 2-column scholarly article reader preserving 100% Google Scholar `citation_*` meta tags & OAI-PMH
 */
class VzJournalThemePlugin extends ThemePlugin
{
    public function isActive()
    {
        if (PKPSessionGuard::isSessionDisable()) {
            return true;
        }
        return parent::isActive();
    }

    public function init(): void
    {
        // Inherit full fallback coverage for all OJS forms, user management, and editorial previews
        $this->setParent('defaultthemeplugin');

        $this->addOption('accentColour', 'FieldColor', [
            'label' => 'VZ Accent Colour',
            'description' => 'Primary brand accent hex matching VZ Journal & VZ Library.',
            'default' => '#1D4ED8',
        ]);

        $this->addOption('portalUrl', 'FieldText', [
            'label' => 'VZ Journal Portal URL',
            'description' => 'Canonical URL of the main VZ Journal Discovery & AI Research Studio portal.',
            'default' => getenv('APP_PORTAL_URL') ?: 'https://journal.vz.gay',
        ]);

        // Load VZ Ecosystem Google Fonts (Plus Jakarta Sans, DM Sans, JetBrains Mono)
        $this->addStyle(
            'vz-google-fonts',
            'https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..600&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap',
            ['baseUrl' => '']
        );

        $accent = (string) ($this->getOption('accentColour') ?: '#1D4ED8');
        $this->addStyle(
            'vzjournal-vars',
            ":root { --vz-accent: {$accent}; }",
            ['inline' => true]
        );

        $this->addStyle('vzjournal-modern', 'styles/vzjournal.css');
        $this->addScript('vzjournal-ui', 'js/vzjournal.js');

        $this->addMenuArea(['primary', 'user']);

        Hook::add('TemplateManager::display', [$this, 'injectEcosystemTemplateVars']);
    }

    /**
     * @param array<int, mixed> $args
     */
    public function injectEcosystemTemplateVars(string $hookName, array $args): bool
    {
        /** @var TemplateManager|null $templateMgr */
        $templateMgr = $args[0] ?? null;
        if (!$templateMgr) {
            return false;
        }

        $portalUrl = (string) ($this->getOption('portalUrl') ?: (getenv('APP_PORTAL_URL') ?: 'https://journal.vz.gay'));
        $auth0Domain = (string) (getenv('VZ_ACCOUNTS_ISSUER') ?: getenv('AUTH0_DOMAIN') ?: 'accounts.vz.gay');
        $auth0Label = (string) (getenv('AUTH0_BUTTON_LABEL') ?: 'Masuk dengan Akun VZ');
        $myAccountUrl = (string) (getenv('VZ_MYACCOUNT_URL') ?: 'https://myaccount.vz.gay');

        $templateMgr->assign([
            'vzPortalUrl' => rtrim($portalUrl, '/'),
            'vzMyAccountUrl' => rtrim($myAccountUrl, '/'),
            'vzLibraryUrl' => 'https://library.vz.gay',
            'vzScienceUrl' => 'https://science.vz.gay',
            'vzDeskUrl' => 'https://desk.vz.gay',
            'vzForumUrl' => 'https://forum.vz.gay',
            'vzSearchUrl' => 'https://search.vz.gay',
            'vzAuthDomain' => $auth0Domain,
            'vzAuthButtonLabel' => $auth0Label,
            'vzCompanyName' => 'PT Galeri Langkah Bahagia Yuwana (galbay)',
        ]);

        return false;
    }

    public function getDisplayName(): string
    {
        return 'VZ Journal Modern Theme';
    }

    public function getDescription(): string
    {
        return 'Modern, responsive, dark/light-capable academic publishing theme unified with the VZ Library & VZ Science ecosystem.';
    }
}
