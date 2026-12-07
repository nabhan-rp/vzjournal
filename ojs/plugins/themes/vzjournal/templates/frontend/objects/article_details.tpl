{**
 * VZ Journal Modern Article Details View (`plugins/themes/vzjournal/templates/frontend/objects/article_details.tpl`)
 * Replaces dated legacy table/column layout with a contemporary scholarly reader while retaining
 * every OJS 3.6 publication variable, DOI pubId plugin, ORCID badge, and plugin hook.
 *}
<article class="obj_article_details vz-article-container">
	{* Left Column: Main Scholarly Content *}
	<div class="vz-article-card main_entry">
		{if $publication->getData('status') !== PKP\publication\PKPPublication::STATUS_PUBLISHED}
			<div class="cmp_notification notice" style="margin-bottom:1.25rem;">
				{capture assign="submissionUrl"}{url page="dashboard" op="editorial" workflowSubmissionId=$article->getId()}{/capture}
				{translate key="submission.viewingPreview" url=$submissionUrl}
			</div>
		{/if}

		<div class="vz-badge-row">
			<span class="vz-oa-badge">OPEN ACCESS</span>
			{if $section}
				<span class="vz-section-badge">{$section->getLocalizedTitle()|escape}</span>
			{/if}
			{if $publication->getData('datePublished')}
				<span class="vz-section-badge">
					{$publication->getData('datePublished')|date_format:$dateFormatShort}
				</span>
			{/if}
		</div>

		<h1 class="vz-article-title page_title">
			{$publication->getLocalizedTitle(null, 'html')|strip_unsafe_html}
		</h1>

		{if $publication->getLocalizedData('subtitle')}
			<h2 class="vz-article-subtitle subtitle">
				{$publication->getLocalizedSubTitle(null, 'html')|strip_unsafe_html}
			</h2>
		{/if}

		{* Authors & ORCID / ROR Affiliations *}
		{if $publication->getData('authors')}
			<ul class="vz-authors-grid authors">
				{foreach from=$publication->getData('authors') item=author}
					<li class="vz-author-chip">
						<span class="vz-author-name">{$author->getFullName()|escape}</span>
						{if count($author->getAffiliations()) > 0}
							<span class="vz-author-affil">
								{foreach from=$author->getAffiliations() item="affiliation" name="affLoop"}
									{if $affiliation->getLocalizedName()}
										{$affiliation->getLocalizedName()|escape}{if !$smarty.foreach.affLoop.last}, {/if}
									{/if}
								{/foreach}
							</span>
						{/if}
						{if $author->getData('orcid')}
							<a href="{$author->getData('orcid')|escape}" target="_blank" rel="noopener" class="vz-mono" style="font-size:0.72rem;color:var(--vz-oa-green);text-decoration:none;">
								ORCID: {$author->getOrcidDisplayValue()|escape}
							</a>
						{/if}
					</li>
				{/foreach}
			</ul>
		{/if}

		{* Abstract *}
		{if $publication->getLocalizedData('abstract')}
			<section class="item abstract" style="margin-top:1.5rem;">
				<h3 class="vz-side-heading">{translate key="article.abstract"}</h3>
				<div class="vz-abstract-prose">
					{$publication->getLocalizedData('abstract')|strip_unsafe_html}
				</div>
			</section>
		{/if}

		{* Keywords *}
		{if !empty($publication->getLocalizedData('keywords'))}
			<section class="item keywords" style="margin-top:1.5rem;">
				<h3 class="vz-side-heading">{translate key="article.subject"}</h3>
				<div class="vz-keywords-wrap">
					{foreach from=$publication->getLocalizedData('keywords') item=keyword}
						<span class="vz-keyword-pill">{$keyword|escape}</span>
					{/foreach}
				</div>
			</section>
		{/if}

		{call_hook name="Templates::Article::Main"}

		{* References *}
		{if $parsedCitations || $publication->getData('citationsRaw')}
			<section class="item references" style="margin-top:2.25rem;padding-top:1.5rem;border-top:1px solid var(--vz-border);">
				<h3 class="vz-side-heading">{translate key="submission.citations"}</h3>
				<div style="font-size:0.88rem;line-height:1.65;color:var(--vz-text-muted);">
					{if $parsedCitations}
						{foreach from=$parsedCitations item=parsedCitation}
							<p style="margin:0 0 0.75rem;">{$parsedCitation->getCitationWithLinks()|strip_unsafe_html} {call_hook name="Templates::Article::Details::Reference" citation=$parsedCitation}</p>
						{/foreach}
					{else}
						{$publication->getData('citationsRaw')|escape|nl2br}
					{/if}
				</div>
			</section>
		{/if}
	</div>

	{* Right Column: Sticky Galleys, DOI, Issue & AI Studio Integration *}
	<aside class="vz-sidebar-sticky entry_details" aria-label="Article Actions and Metadata">
		{if $primaryGalleys}
			<div class="vz-side-panel">
				<h3 class="vz-side-heading">Naskah Lengkap (Full Text)</h3>
				<div class="vz-galley-list">
					{foreach from=$primaryGalleys item=galley}
						{include file="frontend/objects/galley_link.tpl" parent=$article publication=$publication galley=$galley purchaseFee=$currentJournal->getData('purchaseArticleFee') purchaseCurrency=$currentJournal->getData('currency')}
					{/foreach}
				</div>
			</div>
		{/if}

		{* DOI & Persistent Identifiers *}
		{assign var=doiObject value=$publication->getData('doiObject')}
		{if $doiObject}
			<div class="vz-side-panel">
				<h3 class="vz-side-heading">Digital Object Identifier (DOI)</h3>
				<a href="{$doiObject->getResolvingUrl()|escape}" class="vz-mono" style="font-size:0.8rem;word-break:break-all;color:var(--vz-accent);display:block;margin-bottom:0.65rem;">
					{$doiObject->getResolvingUrl()|escape}
				</a>
				<div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
					<button type="button" class="vz-btn-outline" data-vz-copy="{$doiObject->getResolvingUrl()|escape}">
						Copy DOI
					</button>
					<a href="{$vzPortalUrl|escape|default:"https://journal.vz.gay"}/search?q={$doiObject->getData('doi')|escape:"url"}" class="vz-btn-outline">
						AI Matrix ↗
					</a>
				</div>
			</div>
		{/if}

		{* Issue Context *}
		{if $issue}
			<div class="vz-side-panel">
				<h3 class="vz-side-heading">{translate key="issue.issue"}</h3>
				<a href="{url page="issue" op="view" path=$issue->getBestIssueId()}" style="font-weight:600;font-size:0.9rem;color:var(--vz-text);text-decoration:none;">
					{$issue->getIssueIdentification()|escape}
				</a>
			</div>
		{/if}

		{* License *}
		{if $licenseUrl || $ccLicenseBadge}
			<div class="vz-side-panel" style="font-size:0.8rem;color:var(--vz-text-muted);">
				<h3 class="vz-side-heading">{translate key="submission.license"}</h3>
				{if $ccLicenseBadge}
					{$ccLicenseBadge}
				{elseif $licenseUrl}
					<a href="{$licenseUrl|escape}" target="_blank" rel="noopener">{$licenseUrl|escape}</a>
				{/if}
			</div>
		{/if}

		{call_hook name="Templates::Article::Details"}
	</aside>
</article>
