{**
 * VZ Journal Modern Header (`plugins/themes/vzjournal/templates/frontend/components/header.tpl`)
 * Preserves 100% OJS `load_header` Google Scholar & Crossref metadata while rendering the
 * unified VZ Ecosystem 3-Zone Top Bar matching `journal.vz.gay` and `library.vz.gay`.
 *}
<!DOCTYPE html>
<html lang="{$currentLocale|replace:"_":"-"|lower}" dir="{$currentLocaleLangDir|escape|default:"ltr"}">
<head>
	<meta charset="{$defaultCharset|escape|default:"utf-8"}">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>
		{$pageTitleTranslated|strip_tags}
		{if $requestedPage|escape|default:"index" != 'index' && $currentContext && $currentContext->getLocalizedName()}
			— {$currentContext->getLocalizedName()|escape}
		{/if}
		· VZ Journal
	</title>
	<meta property="og:site_name" content="VZ Journal">
	<meta property="og:type" content="{if $requestedPage|default:"" == "article"}article{else}website{/if}">
	<meta name="twitter:card" content="summary_large_image">
	<link rel="alternate" type="text/plain" title="LLMs Manifest" href="/llms.txt">
	<link rel="alternate" type="text/plain" title="LLMs Full Reference" href="/llms-full.txt">

	{* Prevent Dark/Light mode flash on initial paint *}
	<script>
		(function(){try{var s=localStorage.getItem('vz_journal_theme')||localStorage.getItem('vz_library_theme');var d=window.matchMedia('(prefers-color-scheme: dark)').matches;if(s==='dark'||(!s&&d)){document.documentElement.classList.add('dark');document.documentElement.setAttribute('data-theme','dark');}}catch(e){}})();
	</script>

	{* Mandatory OJS 3.6 Header Loader: emits Google Scholar `citation_*`, DC, and plugin headers *}
	{load_header context="frontend" headers=$headers}
	{load_stylesheet context="frontend" stylesheets=$stylesheets}
</head>
<body class="pkp_page_{$requestedPage|escape|default:"index"} pkp_op_{$requestedOp|escape|default:"index"}" dir="{$currentLocaleLangDir|escape|default:"ltr"}">

	<header class="vz-topbar" role="banner">
		<div class="vz-topbar-inner">
			{* Zone 1: Brand Wordmark *}
			<div style="display:flex;align-items:center;gap:0.75rem;">
				{capture assign="homeUrl"}
					{if $currentContext}
						{url page="index" router=PKP\core\PKPApplication::ROUTE_PAGE}
					{else}
						{$vzPortalUrl|escape|default:"https://journal.vz.gay"}
					{/if}
				{/capture}
				<a href="{$homeUrl|trim}" class="vz-brand-group">
					<span class="vz-brand-wordmark">
						{if $currentContext}
							{$currentContext->getLocalizedAcronym()|escape|default:$currentContext->getLocalizedName()|escape}
						{else}
							VZ Journal
						{/if}
					</span>
					<span class="vz-brand-pill">OJS 3.6</span>
				</a>
			</div>

			{* Zone 2: Concise Navigation + VZ Ecosystem Portal Backlinks *}
			<nav class="vz-nav-links" aria-label="Primary Navigation">
				<a href="{$vzPortalUrl|escape|default:"https://journal.vz.gay"}">Portal Riset &amp; DOI</a>
				{if $currentContext}
					<a href="{url router=PKP\core\PKPApplication::ROUTE_PAGE page="issue" op="current"}">{translate key="journal.currentIssue"}</a>
					<a href="{url router=PKP\core\PKPApplication::ROUTE_PAGE page="issue" op="archive"}">{translate key="navigation.archives"}</a>
					<a href="{url router=PKP\core\PKPApplication::ROUTE_PAGE page="about"}">{translate key="navigation.about"}</a>
				{/if}
				<a href="{$vzScienceUrl|escape|default:"https://science.vz.gay"}" target="_blank" rel="noopener">VZ Science ↗</a>
				<a href="{$vzLibraryUrl|escape|default:"https://library.vz.gay"}" target="_blank" rel="noopener">VZ Library ↗</a>
			</nav>

			{* Zone 3: Theme Toggle, Editorial Login / Dashboard & Manuscript Submission CTA *}
			<div class="vz-topbar-actions">
				<button type="button" id="vzThemeToggleBtn" class="vz-btn-icon" aria-label="Toggle Dark or Light Theme" title="Toggle Theme">
					◐
				</button>

				<a href="{$vzMyAccountUrl|escape|default:"https://myaccount.vz.gay"}" target="_blank" rel="noopener" class="vz-btn-outline">
					Akun VZ
				</a>

				{if $isUserLoggedIn}
					<a href="{url router=PKP\core\PKPApplication::ROUTE_PAGE page="submissions"}" class="vz-btn-outline">
						Dashboard
					</a>
				{else}
					<a href="{url router=PKP\core\PKPApplication::ROUTE_PAGE page="login"}" class="vz-btn-outline">
						{translate key="user.login"}
					</a>
				{/if}

				{if $currentContext}
					<a href="{url router=PKP\core\PKPApplication::ROUTE_PAGE page="about" op="submissions"}" class="vz-btn-primary">
						{translate key="about.onlineSubmissions.submitToJournal"}
					</a>
				{/if}
			</div>
		</div>
	</header>

	<main class="pkp_structure_content vz-main-shell" role="main" id="pkp_content_main">
		<div class="pkp_structure_main">
