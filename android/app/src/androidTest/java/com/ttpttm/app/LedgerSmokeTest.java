package com.ttpttm.app;

import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

/** Real WebView smoke: bundled app, sample data, new group, expense, persistence, and Settings. */
@RunWith(AndroidJUnit4.class)
public final class LedgerSmokeTest {
    private String js(ActivityScenario<MainActivity> scenario, String script) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        scenario.onActivity(a -> a.ledgerView().evaluateJavascript(script, value -> { result.set(value); done.countDown(); }));
        assertTrue("WebView did not respond", done.await(10, TimeUnit.SECONDS));
        return result.get();
    }
    private void awaitTrue(ActivityScenario<MainActivity> scenario, String expression) throws Exception {
        long deadline = System.currentTimeMillis() + 30000;
        do {
            if ("true".equals(js(scenario, expression))) return;
            Thread.sleep(250);
        } while (System.currentTimeMillis() < deadline);
        String diagnostics = js(scenario, "JSON.stringify({error:document.querySelector('#form-error')?.textContent, preview:document.querySelector('#split-preview')?.textContent, modal:document.querySelector('#modal')?.open, amount:document.querySelector('#expense-form [name=amount]')?.value, currency:document.querySelector('#expense-form [name=currency]')?.value})");
        fail("Condition did not become true: " + expression + " ; " + diagnostics);
    }
    @Test public void createExpenseAndRestoreAfterRecreation() throws Exception {
        String groupName = "Android smoke " + System.currentTimeMillis();
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            awaitTrue(scenario, "location.origin === 'https://appassets.androidplatform.net' && !!document.querySelector('[data-action=new-group]') && typeof TTPTTMAndroid === 'object'");
            js(scenario, "document.querySelector('[data-action=new-group]').click()");
            awaitTrue(scenario, "!!document.querySelector('#group-form')");
            js(scenario, "document.querySelector('#group-form [name=name]').value='" + groupName + "'; document.querySelector('#group-form [name=members]').value='Friend'; document.querySelector('[data-action=save-group]').click()");
            awaitTrue(scenario, "document.body.innerText.includes('" + groupName + "') && !document.querySelector('#modal').open");
            js(scenario, "document.querySelector('[data-action=new-expense]').click()");
            awaitTrue(scenario, "!!document.querySelector('#expense-form')");
            js(scenario, "document.querySelector('#expense-form [name=title]').value='Smoke lunch'; document.querySelector('#expense-form [name=amount]').value='100'; document.querySelector('#expense-form [name=amount]').dispatchEvent(new Event('input',{bubbles:true}));");
            awaitTrue(scenario, "document.querySelector('#split-preview')?.textContent.includes('Ready to save')");
            js(scenario, "document.querySelector('[data-action=save-expense]').click()");
            awaitTrue(scenario, "document.body.innerText.includes('Smoke lunch') && !document.querySelector('#modal').open");
            awaitTrue(scenario, "JSON.parse(localStorage.getItem('ttpttm-v1')).records.some(r=>r.group.name==='" + groupName + "'&&r.group.expenses.some(e=>e.title==='Smoke lunch'&&e.amount===10000))");
            scenario.recreate();
            awaitTrue(scenario, "!!document.querySelector('[data-action=nav][data-id=groups]')");
            js(scenario, "document.querySelector('[data-action=nav][data-id=groups]').click()");
            awaitTrue(scenario, "document.body.innerText.includes('" + groupName + "')");
            js(scenario, "document.querySelector('[data-action=nav][data-id=settings]').click()");
            awaitTrue(scenario, "!!document.querySelector('[name=sharing-server]') && document.body.innerText.includes('Offline mode')");
        }
    }
}
