{**
 * VZ Journal Modern Institutional Footer (`plugins/themes/vzjournal/templates/frontend/components/footer.tpl`)
 *}
		</div>{* .pkp_structure_main *}
	</main>

	<footer class="vz-footer" role="contentinfo">
		<div class="vz-footer-inner">
			<div>
				<strong class="vz-display" style="color:var(--vz-text);font-size:1rem;display:block;margin-bottom:0.5rem;">
					{if $currentContext}{$currentContext->getLocalizedName()|escape}{else}VZ Journal Publishing{/if}
				</strong>
				<p style="margin:0 0 0.75rem;">
					Penerbitan jurnal ilmiah akses terbuka berbasis Open Journal Systems (OJS 3.6) pada ekosistem akademik <strong>vz.gay</strong>.
				</p>
				<p class="vz-mono" style="font-size:0.74rem;margin:0;">
					{$vzCompanyName|escape|default:"PT Galeri Langkah Bahagia Yuwana (galbay)"}
				</p>
			</div>

			<div>
				<strong class="vz-display" style="color:var(--vz-text);display:block;margin-bottom:0.5rem;">Jurnal &amp; Pengindeksan</strong>
				<div style="display:flex;flex-direction:column;gap:0.35rem;">
					<a href="{$vzPortalUrl|escape|default:"https://journal.vz.gay"}">VZ Journal Portal &amp; AI Matrix (journal.vz.gay)</a>
					<a href="{$vzPortalUrl|escape|default:"https://journal.vz.gay"}/cfp">Papan Call for Papers</a>
					<a href="{url router=PKP\core\PKPApplication::ROUTE_PAGE page="oai" op="index"}">OAI-PMH 2.0 Repository Endpoint</a>
					<a href="{url router=PKP\core\PKPApplication::ROUTE_PAGE page="search"}">Pencarian Naskah OJS</a>
					<a href="/sitemap.xml">XML Sitemap OJS</a>
					<a href="/llms.txt">AI Crawler Manifest (/llms.txt)</a>
				</div>
			</div>

			<div>
				<strong class="vz-display" style="color:var(--vz-text);display:block;margin-bottom:0.5rem;">Ekosistem vz.gay</strong>
				<div style="display:flex;flex-direction:column;gap:0.35rem;">
					<a href="{$vzLibraryUrl|escape|default:"https://library.vz.gay"}" target="_blank" rel="noopener">VZ Library (library.vz.gay)</a>
					<a href="{$vzScienceUrl|escape|default:"https://science.vz.gay"}" target="_blank" rel="noopener">VZ Science &amp; Knowledge (science.vz.gay)</a>
					<a href="{$vzDeskUrl|escape|default:"https://desk.vz.gay"}" target="_blank" rel="noopener">VZ Desk Manuscript Studio (desk.vz.gay)</a>
					<a href="{$vzForumUrl|escape|default:"https://forum.vz.gay"}" target="_blank" rel="noopener">VZ Academic Forum (forum.vz.gay)</a>
					<a href="{$vzSearchUrl|escape|default:"https://search.vz.gay"}" target="_blank" rel="noopener">VZ Search Engine (search.vz.gay)</a>
					<a href="{$vzMyAccountUrl|escape|default:"https://myaccount.vz.gay"}" target="_blank" rel="noopener">Akun VZ (myaccount.vz.gay)</a>
				</div>
			</div>
		</div>

		{call_hook name="Templates::Common::Footer::PageFooter"}
	</footer>

	{load_script context="frontend" scripts=$scripts}
</body>
</html>
